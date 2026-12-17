import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { AlertSupport, AlertThresholds, SubscribePayload } from './alerts';
import {
  alertOffCopy,
  alertOnCopy,
  buildSubscribePayload,
  DEFAULT_ALERT_THRESHOLDS,
  detectAlertSupport,
  existingPushEndpoint,
  parseStoredAlertThresholds,
  serializeAlertThresholds,
  urlBase64ToUint8Array,
  WAVE_LIMIT_OPTIONS_M,
  WIND_LIMIT_OPTIONS_KMH,
} from './alerts';

const feature = await loadFeature('./alerts.feature');

/** Words and names that would turn the card into a verdict or advice. */
const VERDICT_WORDS =
  /\b(go|good|great|epic|firing|pumping|worth|should|bring|recommend\w*|it'?s on|wakes? up|SUP|Foamie|Longboard)\b/i;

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
});
