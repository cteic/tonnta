import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  AlertSupport,
  AlertThresholds,
  FetchLike,
  RegisteredAlertStatus,
  SubscribePayload,
  SubscriptionLookup,
} from './alerts';
import {
  alertElsewhereCopy,
  alertOffCopy,
  alertOnCopy,
  buildSubscribePayload,
  DEFAULT_ALERT_THRESHOLDS,
  detectAlertSupport,
  disableAlertSubscription,
  existingPushEndpoint,
  limitOptions,
  lookupSubscription,
  parseStoredAlertThresholds,
  registeredStatusFor,
  serializeAlertThresholds,
  urlBase64ToUint8Array,
  WAVE_LIMIT_OPTIONS_M,
  WIND_LIMIT_OPTIONS_KMH,
} from './alerts';

const feature = await loadFeature('./alerts.feature');

/** Words and names that would turn the card into a verdict or advice. */
const VERDICT_WORDS =
  /\b(go|good|great|epic|firing|pumping|worth|should|bring|recommend\w*|it'?s on|wakes? up|SUP|Foamie|Longboard)\b/i;

const WORKER = 'https://worker.test';
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';

interface LookupCall {
  input: string;
  init: RequestInit;
}

/** A worker that answers `POST /subscription` with one status and body, recording each call. */
function workerAnswering(status: number, body: unknown, calls: LookupCall[] = []): FetchLike {
  return async (input, init) => {
    calls.push({ input, init });
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
}

const VALID_SUBSCRIPTION = {
  endpoint: 'https://push.example/sub/abc123',
  keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
};

describeFeature(feature, ({ Scenario }) => {
  Scenario('A valid browser subscription becomes a subscribe payload', ({ Given, When, Then }) => {
    let input: unknown;
    let payload: SubscribePayload | undefined;

    Given('a push subscription with an endpoint and both keys', () => {
      input = VALID_SUBSCRIPTION;
    });
    When('I build the subscribe payload for donabate', () => {
      payload = buildSubscribePayload(input, 'donabate');
    });
    Then('the payload carries the endpoint, keys and default thresholds', () => {
      expect(payload).toEqual({
        endpoint: 'https://push.example/sub/abc123',
        p256dh: 'p256dh-key',
        auth_key: 'auth-key',
        spot_id: 'donabate',
        min_wave_m: 0.5,
        max_wind_kmh: 25,
      });
    });
  });

  Scenario('A subscription missing keys is rejected', ({ Given, When, Then }) => {
    let input: unknown;
    let payload: SubscribePayload | undefined;

    Given('a push subscription with an endpoint but no keys', () => {
      input = { endpoint: 'https://push.example/sub/abc123' };
    });
    When('I build the subscribe payload for donabate', () => {
      payload = buildSubscribePayload(input, 'donabate');
    });
    Then('no payload is produced', () => {
      expect(payload).toBeUndefined();
    });
  });

  Scenario('A subscription with an empty endpoint is rejected', ({ Given, When, Then }) => {
    let input: unknown;
    let payload: SubscribePayload | undefined;

    Given('a push subscription with an empty endpoint', () => {
      input = { ...VALID_SUBSCRIPTION, endpoint: '' };
    });
    When('I build the subscribe payload for donabate', () => {
      payload = buildSubscribePayload(input, 'donabate');
    });
    Then('no payload is produced', () => {
      expect(payload).toBeUndefined();
    });
  });

  Scenario('Custom thresholds are carried through', ({ Given, When, Then }) => {
    let input: unknown;
    let payload: SubscribePayload | undefined;

    Given('a push subscription with an endpoint and both keys', () => {
      input = VALID_SUBSCRIPTION;
    });
    When('I build the subscribe payload with a 0.6m wave threshold', () => {
      payload = buildSubscribePayload(input, 'donabate', { minWaveM: 0.6, maxWindKmh: 20 });
    });
    Then('the payload asks for waves of at least 0.6m', () => {
      expect(payload?.min_wave_m).toBe(0.6);
      expect(payload?.max_wind_kmh).toBe(20);
    });
  });

  Scenario('The VAPID key decodes to bytes', ({ Given, When, Then }) => {
    let key = '';
    let bytes: Uint8Array | undefined;

    Given('a url-safe base64 VAPID public key', () => {
      // "hello" in url-safe base64
      key = 'aGVsbG8';
    });
    When('I decode it', () => {
      bytes = urlBase64ToUint8Array(key);
    });
    Then('I get a byte array matching the key contents', () => {
      expect(Array.from(bytes ?? [])).toEqual([104, 101, 108, 108, 111]);
    });
  });

  Scenario('iOS Safari in the browser is told to install first', ({ Given, When, Then }) => {
    let support: AlertSupport | undefined;
    let ua = '';

    Given('an iPhone browser without push APIs', () => {
      ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)';
    });
    When('I detect alert support', () => {
      support = detectAlertSupport({}, {}, ua);
    });
    Then('support is ios-needs-install', () => {
      expect(support).toBe('ios-needs-install');
    });
  });

  Scenario('A browser with push APIs is supported', ({ Given, When, Then }) => {
    let support: AlertSupport | undefined;

    Given('a browser with service worker and push APIs', () => {
      // simulated below
    });
    When('I detect alert support', () => {
      support = detectAlertSupport({ serviceWorker: {} }, { PushManager: {} }, 'Mozilla/5.0');
    });
    Then('support is supported', () => {
      expect(support).toBe('supported');
    });
  });
  Scenario(
    'A device with no service worker reads no push endpoint instead of waiting',
    ({ Given, When, Then }) => {
      let source: Parameters<typeof existingPushEndpoint>[0] = {};
      let endpoint: string | undefined = 'unset';
      Given('a browser where no service worker is registered', () => {
        source = { serviceWorker: { getRegistration: async () => undefined } };
      });
      When('I read the existing push endpoint', async () => {
        endpoint = await existingPushEndpoint(source);
      });
      Then('there is none, and the read settles', () => {
        expect(endpoint).toBeUndefined();
      });
    }
  );
  Scenario('The card states the alert rule as facts for the spot', ({ Given, When, Then, And }) => {
    let thresholds: AlertThresholds = DEFAULT_ALERT_THRESHOLDS;
    let off = '';
    let on = '';
    Given('limits of 0.8 m waves and 20 km/h wind', () => {
      thresholds = { minWaveM: 0.8, maxWindKmh: 20 };
    });
    When('I write the card copy for Rossnowlagh', () => {
      off = alertOffCopy('Rossnowlagh', thresholds);
      on = alertOnCopy('Rossnowlagh', thresholds);
    });
    Then('the off copy names Rossnowlagh, both limits, daylight and the next day', () => {
      expect(off).toBe(
        'Get a notification when the forecast for Rossnowlagh shows waves of at least 0.8 m ' +
          'and wind of at most 20 km/h, in daylight, within the next day. Free, no account.'
      );
    });
    And('the on copy names Rossnowlagh and both limits', () => {
      expect(on).toContain('Rossnowlagh');
      expect(on).toContain('at least 0.8 m');
      expect(on).toContain('at most 20 km/h');
    });
    And('neither copy has a verdict, recommendation or board', () => {
      expect(off).not.toMatch(VERDICT_WORDS);
      expect(on).not.toMatch(VERDICT_WORDS);
      expect(off).not.toContain('Donabate');
    });
  });

  Scenario('Limits picked on this device are read back', ({ Given, When, Then }) => {
    let raw: string | null = null;
    let read: AlertThresholds | undefined;
    Given('limits of 1.0 m waves and 30 km/h wind saved on this device', () => {
      raw = serializeAlertThresholds({ minWaveM: 1.0, maxWindKmh: 30 });
    });
    When('I read the stored limits', () => {
      read = parseStoredAlertThresholds(raw);
    });
    Then('I get 1.0 m waves and 30 km/h wind', () => {
      expect(read).toEqual({ minWaveM: 1.0, maxWindKmh: 30 });
    });
  });

  Scenario('Stored limits that the card does not offer are ignored', ({ When, Then }) => {
    let results: (AlertThresholds | undefined)[] = [];
    When('I read stored limits that are missing, not JSON, the wrong shape or not on offer', () => {
      results = [
        null,
        'not json',
        '"0.5"',
        JSON.stringify({ minWaveM: '0.5', maxWindKmh: 25 }),
        JSON.stringify({ minWaveM: 0.5 }),
        JSON.stringify({ minWaveM: 0.7, maxWindKmh: 25 }),
        JSON.stringify({ minWaveM: 0.5, maxWindKmh: 100 }),
      ].map(parseStoredAlertThresholds);
    });
    Then('no stored limits are returned', () => {
      expect(results).toEqual(results.map(() => undefined));
    });
  });

  Scenario('Every offered limit can be stored and read back', ({ Then, And }) => {
    Then('each wave and wind option survives a save and a read', () => {
      for (const minWaveM of WAVE_LIMIT_OPTIONS_M) {
        for (const maxWindKmh of WIND_LIMIT_OPTIONS_KMH) {
          const limits = { minWaveM, maxWindKmh };
          expect(parseStoredAlertThresholds(serializeAlertThresholds(limits))).toEqual(limits);
        }
      }
    });
    And('the default limits are among the options', () => {
      expect(WAVE_LIMIT_OPTIONS_M).toContain(DEFAULT_ALERT_THRESHOLDS.minWaveM);
      expect(WIND_LIMIT_OPTIONS_KMH).toContain(DEFAULT_ALERT_THRESHOLDS.maxWindKmh);
    });
  });
  Scenario('Alerts stored for this beach show the stored limits', ({ Given, When, Then, And }) => {
    let fetchImpl: FetchLike = workerAnswering(500, undefined);
    const calls: LookupCall[] = [];
    let lookup: SubscriptionLookup = { kind: 'unknown' };
    Given('the worker holds alerts for donabate at 0.4 m waves and 30 km/h wind', () => {
      fetchImpl = workerAnswering(
        200,
        { spot_id: 'donabate', min_wave_m: 0.4, max_wind_kmh: 30 },
        calls
      );
    });
    When("the card on the donabate page checks this browser's alerts", async () => {
      lookup = await lookupSubscription(fetchImpl, WORKER, ENDPOINT);
    });
    Then('the alerts read as on', () => {
      expect(registeredStatusFor(lookup, 'donabate')).toBe('on');
      expect(calls).toEqual([
        {
          input: `${WORKER}/subscription`,
          init: {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: ENDPOINT }),
          },
        },
      ]);
    });
    And('the limits are the stored 0.4 m and 30 km/h', () => {
      expect(lookup).toEqual({
        kind: 'found',
        subscription: { spotId: 'donabate', thresholds: { minWaveM: 0.4, maxWindKmh: 30 } },
      });
    });
    And('0.4 m is offered alongside the usual wave limits', () => {
      expect(limitOptions(WAVE_LIMIT_OPTIONS_M, 0.4)).toEqual([0.3, 0.4, 0.5, 0.8, 1.0, 1.5]);
      expect(limitOptions(WIND_LIMIT_OPTIONS_KMH, 30)).toEqual([...WIND_LIMIT_OPTIONS_KMH]);
    });
  });

  Scenario(
    'Alerts stored for another beach are named, not claimed for this one',
    ({ Given, When, Then, And }) => {
      let fetchImpl: FetchLike = workerAnswering(500, undefined);
      let lookup: SubscriptionLookup = { kind: 'unknown' };
      Given('the worker holds alerts for rossnowlagh at 0.8 m waves and 20 km/h wind', () => {
        fetchImpl = workerAnswering(200, {
          spot_id: 'rossnowlagh',
          min_wave_m: 0.8,
          max_wind_kmh: 20,
        });
      });
      When("the card on the donabate page checks this browser's alerts", async () => {
        lookup = await lookupSubscription(fetchImpl, WORKER, ENDPOINT);
      });
      Then('the alerts read as set for another beach', () => {
        expect(registeredStatusFor(lookup, 'donabate')).toBe('elsewhere');
      });
      And('the copy names Rossnowlagh and offers to move them to Donabate', () => {
        const copy = alertElsewhereCopy('Rossnowlagh', 'Donabate', {
          minWaveM: 0.8,
          maxWindKmh: 20,
        });
        expect(copy).toBe(
          'Alerts are on for Rossnowlagh: waves of at least 0.8 m and wind of at most 20 km/h. ' +
            'You can move them to Donabate instead.'
        );
        expect(copy).not.toMatch(VERDICT_WORDS);
      });
    }
  );

  Scenario(
    'A browser subscription the worker does not hold reads as off',
    ({ Given, When, Then }) => {
      let fetchImpl: FetchLike = workerAnswering(500, undefined);
      let lookup: SubscriptionLookup = { kind: 'unknown' };
      Given('the worker holds no alerts for this browser', () => {
        fetchImpl = workerAnswering(404, { error: 'not found' });
      });
      When("the card on the donabate page checks this browser's alerts", async () => {
        lookup = await lookupSubscription(fetchImpl, WORKER, ENDPOINT);
      });
      Then('the alerts read as off', () => {
        expect(lookup).toEqual({ kind: 'missing' });
        expect(registeredStatusFor(lookup, 'donabate')).toBe('off');
      });
    }
  );

  Scenario('A failed check is neither on nor off', ({ Given, When, Then }) => {
    let workers: FetchLike[] = [];
    const statuses: RegisteredAlertStatus[] = [];
    Given('the worker cannot be reached, answers 500, or answers a malformed body', () => {
      workers = [
        async () => {
          throw new TypeError('Failed to fetch');
        },
        workerAnswering(500, { error: 'boom' }),
        workerAnswering(200, { spot_id: 'donabate', min_wave_m: '0.5', max_wind_kmh: 25 }),
      ];
    });
    When("the card on the donabate page checks this browser's alerts each time", async () => {
      for (const worker of workers) {
        const lookup = await lookupSubscription(worker, WORKER, ENDPOINT);
        statuses.push(registeredStatusFor(lookup, 'donabate'));
      }
    });
    Then('each check reads as not checked', () => {
      expect(statuses).toEqual(['unchecked', 'unchecked', 'unchecked']);
    });
  });
  Scenario(
    'Turning alerts off can be retried after a failed delete',
    ({ Given, When, Then, And }) => {
      const events: string[] = [];
      const calls: LookupCall[] = [];
      const subscription = {
        endpoint: ENDPOINT,
        async unsubscribe() {
          events.push('browser unsubscribe');
          return true;
        },
      };
      let fetchImpl: FetchLike;
      Given('the worker rejects the first delete and accepts the retry', () => {
        fetchImpl = (input, init) => {
          const status = calls.length === 0 ? 503 : 200;
          events.push(`worker ${status}`);
          return workerAnswering(status, undefined, calls)(input, init);
        };
      });
      When('the first opt-out fails', async () => {
        await expect(disableAlertSubscription(fetchImpl, WORKER, subscription)).rejects.toThrow(
          'unsubscribe failed: 503'
        );
      });
      Then('the browser keeps its subscription', () => {
        expect(events).toEqual(['worker 503']);
      });
      And('retry deletes the same endpoint before browser cleanup', async () => {
        await disableAlertSubscription(fetchImpl, WORKER, subscription);
        expect(events).toEqual(['worker 503', 'worker 200', 'browser unsubscribe']);
        const request: LookupCall = {
          input: `${WORKER}/subscribe`,
          init: {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: ENDPOINT }),
          },
        };
        expect(calls).toEqual([request, request]);
      });
    }
  );

  Scenario('Browser cleanup failure does not undo a successful delete', ({ Given, When, Then }) => {
    let cleanupCalls = 0;
    const subscription = {
      endpoint: ENDPOINT,
      async unsubscribe() {
        cleanupCalls += 1;
        throw new DOMException('Browser cleanup failed', 'AbortError');
      },
    };
    let fetchImpl: FetchLike;
    Given('the worker has no remaining alert for the endpoint', () => {
      fetchImpl = workerAnswering(200, {});
    });
    When('I turn the alerts off', async () => {
      await expect(disableAlertSubscription(fetchImpl, WORKER, subscription)).resolves.toBe(
        undefined
      );
    });
    Then('browser cleanup was attempted without reporting alerts are still enabled', () => {
      expect(cleanupCalls).toBe(1);
    });
  });
});
