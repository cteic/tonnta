import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import type { WorkerContext, WorkerEnv } from './index';
import worker, { ALERT_PAGE_SIZE } from './index';
import { createTestDatabase } from './testing/sqlite-d1';
import type { TestDatabase } from './testing/sqlite-d1';

const push = vi.hoisted(() => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

vi.mock('web-push', () => ({ default: push }));

const feature = await loadFeature('./index.feature');

const SITE = 'https://tonnta.surf';
const WWW = 'https://www.tonnta.surf';
const NOON_ON_THE_4TH = Date.parse('2026-07-04T11:00:00Z');
const ROSSNOWLAGH_LATITUDE = '54.555';

function workerEnv(db: TestDatabase, alerts: string | null = 'on'): WorkerEnv {
  return {
    ...(alerts === null ? {} : { ALERTS: alerts }),
    DB: db,
    CACHE: {
      get: () => Promise.resolve(null),
      put: () => Promise.resolve(),
    },
    SITE_ORIGIN: SITE,
    ALLOWED_ORIGINS: WWW,
    VAPID_PUBLIC_KEY: 'public',
    VAPID_PRIVATE_KEY: 'private',
    VAPID_SUBJECT: 'mailto:alerts@tonnta.test',
  };
}

/** A worker env whose cache keeps what it is given, as KV does, so the per-IP limiter counts. */
function workerEnvWithStoringCache(db: TestDatabase): WorkerEnv {
  const store = new Map<string, string>();
  return {
    ...workerEnv(db),
    CACHE: {
      get: (key: string) => Promise.resolve(store.get(key) ?? null),
      put: (key: string, value: string) => {
        store.set(key, value);
        return Promise.resolve();
      },
    },
  };
}

/** Collects what the handler hands to `waitUntil`, so a test can await it. */
function testContext(): { ctx: WorkerContext; settled: () => Promise<unknown> } {
  const pending: Promise<unknown>[] = [];
  const ctx: WorkerContext = {
    waitUntil: (promise: Promise<unknown>) => {
      pending.push(promise);
    },
  };
  return { ctx, settled: () => Promise.all(pending) };
}

interface CallOptions {
  origin?: string;
  body?: string;
  ip?: string;
}

async function call(
  env: WorkerEnv,
  method: string,
  path: string,
  { origin, body, ip }: CallOptions = {}
): Promise<Response> {
  const headers = new Headers();
  if (origin !== undefined) headers.set('Origin', origin);
  if (ip !== undefined) headers.set('CF-Connecting-IP', ip);
  const request = new Request(`https://worker.test${path}`, {
    method,
    headers,
    body: body ?? null,
  });
  return worker.fetch(request, env, testContext().ctx);
}

async function runCron(env: WorkerEnv): Promise<void> {
  const { ctx, settled } = testContext();
  await worker.scheduled(new Event('scheduled'), env, ctx);
  await settled();
}

function subscriptions(db: TestDatabase): Record<string, unknown>[] {
  return db.query('SELECT * FROM alert_subscriptions ORDER BY endpoint');
}

function endpointsOf(db: TestDatabase): unknown[] {
  return subscriptions(db).map((row) => row.endpoint);
}

interface SeedLimits {
  minWaveM?: number;
  maxWindKmh?: number;
}

function seed(
  db: TestDatabase,
  endpoint: string,
  spotId: string,
  lastAlertedAt?: string,
  { minWaveM = 0.4, maxWindKmh = 25 }: SeedLimits = {}
): void {
  db.exec(
    `INSERT INTO alert_subscriptions (endpoint, p256dh, auth_key, spot_id, min_wave_m, max_wind_kmh, last_alerted_at)
     VALUES ('${endpoint}', 'p256dh', 'auth', '${spotId}', ${minWaveM}, ${maxWindKmh}, ${lastAlertedAt === undefined ? 'NULL' : `'${lastAlertedAt}'`})`
  );
}

/** Open-Meteo hours on 4 July: 0.2m in the morning, 0.6m from 13:00 to 16:00 UTC, wind 12km/h. */
const HOURS = Array.from({ length: 9 }, (_, index) => 8 + index);
const forecastTimes = HOURS.map((hour) => `2026-07-04T${String(hour).padStart(2, '0')}:00`);

function requestUrl(input: RequestInfo | URL): URL {
  if (input instanceof URL) return input;
  return new URL(typeof input === 'string' ? input : input.url);
}

/** A fake Open-Meteo that fails for Rossnowlagh when asked to. */
function openMeteo({ rossnowlaghDown }: { rossnowlaghDown: boolean }) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = requestUrl(input);
    if (rossnowlaghDown && url.searchParams.get('latitude') === ROSSNOWLAGH_LATITUDE) {
      return new Response('unavailable', { status: 503 });
    }
    const hourly =
      url.hostname === 'marine-api.open-meteo.com'
        ? {
            time: forecastTimes,
            wave_height: HOURS.map((hour) => (hour >= 13 ? 0.6 : 0.2)),
            wave_period: HOURS.map(() => 5),
            wave_direction: HOURS.map(() => 90),
            sea_surface_temperature: HOURS.map(() => null),
          }
        : {
            time: forecastTimes,
            wind_speed_10m: HOURS.map(() => 12),
            wind_direction_10m: HOURS.map(() => 250),
            wind_gusts_10m: HOURS.map(() => 16),
          };
    return new Response(JSON.stringify({ hourly }), { status: 200 });
  });
}

/** The push service answers each endpoint with the status listed, or accepts it. */
function pushServiceAnswering(
  failures: Record<string, number>,
  payloads: unknown[] = []
): string[] {
  const sent: string[] = [];
  push.sendNotification.mockImplementation(
    async (subscription: { endpoint: string }, payload: unknown) => {
      sent.push(subscription.endpoint);
      const parsed: unknown = typeof payload === 'string' ? JSON.parse(payload) : payload;
      payloads.push(parsed);
      const statusCode = failures[subscription.endpoint];
      if (statusCode !== undefined) {
        throw Object.assign(new Error('push failed'), { statusCode });
      }
      return { statusCode: 201 };
    }
  );
  return sent;
}

function atNoonOnThe4th(): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON_ON_THE_4TH);
}

const FCM = 'https://fcm.googleapis.com/fcm/send';

/** Words and names that would turn the alert into a verdict or advice. */
const VERDICT_WORDS =
  /\b(go|good|great|epic|firing|pumping|worth|should|bring|recommend\w*|it'?s on|SUP|Foamie|Longboard)\b/i;

interface PushPayload {
  title: string;
  body: string;
}

function isPushPayload(value: unknown): value is PushPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    'title' in value &&
    typeof value.title === 'string' &&
    'body' in value &&
    typeof value.body === 'string'
  );
}

describeFeature(feature, ({ Scenario, ScenarioOutline, AfterEachScenario }) => {
  AfterEachScenario(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    push.sendNotification.mockReset();
    push.setVapidDetails.mockReset();
  });

  Scenario('An unknown path is not found', ({ When, Then }) => {
    let response: Response | undefined;
    When('a browser asks for /nowhere', async () => {
      response = await call(workerEnv(createTestDatabase()), 'GET', '/nowhere');
    });
    Then('the worker answers 404 with an error body', async () => {
      expect(response?.status).toBe(404);
      expect(await response?.json()).toEqual({ error: 'not found' });
    });
  });

  Scenario('A known path with the wrong method is not found', ({ When, Then }) => {
    let response: Response | undefined;
    When('a browser sends GET to /subscribe', async () => {
      response = await call(workerEnv(createTestDatabase()), 'GET', '/subscribe');
    });
    Then('the worker answers 404 with an error body', async () => {
      expect(response?.status).toBe(404);
      expect(await response?.json()).toEqual({ error: 'not found' });
    });
  });

  Scenario('A preflight from an allowed site names that site', ({ Given, When, Then, And }) => {
    let env: WorkerEnv | undefined;
    let response: Response | undefined;
    Given('https://www.tonnta.surf is on the allow-list', () => {
      env = workerEnv(createTestDatabase());
    });
    When('https://www.tonnta.surf sends a preflight for /subscribe', async () => {
      if (env === undefined) throw new Error('env not set up');
      response = await call(env, 'OPTIONS', '/subscribe', { origin: WWW });
    });
    Then('the worker answers 204', () => {
      expect(response?.status).toBe(204);
    });
    And('the response allows https://www.tonnta.surf to POST and DELETE', () => {
      expect(response?.headers.get('Access-Control-Allow-Origin')).toBe(WWW);
      expect(response?.headers.get('Access-Control-Allow-Methods')).toContain('POST');
      expect(response?.headers.get('Access-Control-Allow-Methods')).toContain('DELETE');
    });
    And('the response varies by origin', () => {
      expect(response?.headers.get('Vary')).toBe('Origin');
    });
  });

  Scenario('A preflight from any other site keeps the site origin', ({ Given, When, Then }) => {
    let env: WorkerEnv | undefined;
    let response: Response | undefined;
    Given('https://www.tonnta.surf is on the allow-list', () => {
      env = workerEnv(createTestDatabase());
    });
    When('https://example.com sends a preflight for /subscribe', async () => {
      if (env === undefined) throw new Error('env not set up');
      response = await call(env, 'OPTIONS', '/subscribe', { origin: 'https://example.com' });
    });
    Then('the response allows only https://tonnta.surf', () => {
      expect(response?.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
    });
  });

  Scenario('A browser subscribes and then unsubscribes', ({ Given, When, Then, And }) => {
    const db = createTestDatabase();
    const env = workerEnv(db);
    const endpoint = `${FCM}/round-trip`;
    let subscribed: Response | undefined;
    let unsubscribed: Response | undefined;
    Given('no browser has subscribed to alerts', () => {
      expect(subscriptions(db)).toEqual([]);
    });
    When('a browser subscribes with a push service endpoint and no preferences', async () => {
      subscribed = await call(env, 'POST', '/subscribe', {
        origin: WWW,
        body: JSON.stringify({ endpoint, p256dh: 'p256dh', auth_key: 'auth' }),
      });
    });
    Then('the subscribe is answered 200', () => {
      expect(subscribed?.status).toBe(200);
      expect(subscribed?.headers.get('Access-Control-Allow-Origin')).toBe(WWW);
    });
    And('the subscription is stored for Donabate with the default thresholds', () => {
      expect(subscriptions(db)).toMatchObject([
        { endpoint, spot_id: 'donabate', min_wave_m: 0.4, max_wind_kmh: 25 },
      ]);
    });
    When('the same browser unsubscribes', async () => {
      unsubscribed = await call(env, 'DELETE', '/subscribe', {
        origin: WWW,
        body: JSON.stringify({ endpoint }),
      });
    });
    Then('the unsubscribe is answered 200', () => {
      expect(unsubscribed?.status).toBe(200);
    });
    And('no subscription is stored', () => {
      expect(subscriptions(db)).toEqual([]);
    });
  });

  Scenario('An invalid subscription is refused', ({ Given, When, Then, And }) => {
    const db = createTestDatabase();
    const env = workerEnv(db);
    const statuses: number[] = [];
    Given('no browser has subscribed to alerts', () => {
      expect(subscriptions(db)).toEqual([]);
    });
    When(
      'a browser subscribes with a non push service endpoint, an unknown spot, a missing key and a body that is not JSON',
      async () => {
        const bodies = [
          JSON.stringify({ endpoint: 'https://victim.example/hook', p256dh: 'k', auth_key: 'a' }),
          JSON.stringify({ endpoint: `${FCM}/a`, p256dh: 'k', auth_key: 'a', spot_id: 'atlantis' }),
          JSON.stringify({ endpoint: `${FCM}/a`, p256dh: 'k' }),
          'not json',
        ];
        for (const body of bodies) {
          const response = await call(env, 'POST', '/subscribe', { body });
          statuses.push(response.status);
        }
      }
    );
    Then('each request is answered 400', () => {
      expect(statuses).toEqual([400, 400, 400, 400]);
    });
    And('no subscription is stored', () => {
      expect(subscriptions(db)).toEqual([]);
    });
    And('an unsubscribe without an endpoint is answered 400', async () => {
      const response = await call(env, 'DELETE', '/subscribe', {
        body: JSON.stringify({ p256dh: 'k' }),
      });
      expect(response.status).toBe(400);
    });
  });

  Scenario(
    'A subscription with an oversized endpoint or key is refused',
    ({ Given, When, Then, And }) => {
      const db = createTestDatabase();
      const env = workerEnv(db);
      const statuses: number[] = [];
      Given('no browser has subscribed to alerts', () => {
        expect(subscriptions(db)).toEqual([]);
      });
      When(
        'a browser subscribes with an oversized endpoint, an oversized p256dh, an oversized auth_key and an empty key',
        async () => {
          const bodies = [
            { endpoint: `${FCM}/${'e'.repeat(2048)}`, p256dh: 'k', auth_key: 'a' },
            { endpoint: `${FCM}/a`, p256dh: 'k'.repeat(97), auth_key: 'a' },
            { endpoint: `${FCM}/a`, p256dh: 'k', auth_key: 'a'.repeat(33) },
            { endpoint: `${FCM}/a`, p256dh: '', auth_key: 'a' },
          ];
          for (const body of bodies) {
            const response = await call(env, 'POST', '/subscribe', { body: JSON.stringify(body) });
            statuses.push(response.status);
          }
        }
      );
      Then('each request is answered 400', () => {
        expect(statuses).toEqual([400, 400, 400, 400]);
      });
      And('no subscription is stored', () => {
        expect(subscriptions(db)).toEqual([]);
      });
    }
  );

  Scenario(
    'Limits outside the allowed range are stored at the nearest allowed value',
    ({ Given, When, Then, And }) => {
      const db = createTestDatabase();
      const env = workerEnv(db);
      const endpoint = `${FCM}/limits`;
      let subscribed: Response | undefined;
      Given('no browser has subscribed to alerts', () => {
        expect(subscriptions(db)).toEqual([]);
      });
      When('a browser subscribes asking for 9999m waves and wind of at most -5km/h', async () => {
        subscribed = await call(env, 'POST', '/subscribe', {
          body: JSON.stringify({
            endpoint,
            p256dh: 'p256dh',
            auth_key: 'auth',
            min_wave_m: 9999,
            max_wind_kmh: -5,
          }),
        });
      });
      Then('the subscribe is answered 200', () => {
        expect(subscribed?.status).toBe(200);
      });
      And('the subscription is stored with 5m waves and 5km/h wind', () => {
        expect(subscriptions(db)).toMatchObject([{ endpoint, min_wave_m: 5, max_wind_kmh: 5 }]);
      });
      When(
        'the same browser subscribes asking for -1m waves and a wind limit too large for a number',
        async () => {
          // JSON.parse reads 1e999 as Infinity, so the body is written by hand.
          subscribed = await call(env, 'POST', '/subscribe', {
            body: `{"endpoint":"${endpoint}","p256dh":"p256dh","auth_key":"auth","min_wave_m":-1,"max_wind_kmh":1e999}`,
          });
        }
      );
      Then('the subscription is stored with 0.1m waves and 100km/h wind', () => {
        expect(subscribed?.status).toBe(200);
        expect(subscriptions(db)).toMatchObject([{ endpoint, min_wave_m: 0.1, max_wind_kmh: 100 }]);
      });
    }
  );

  Scenario('One address that subscribes too often is refused', ({ Given, When, Then, And }) => {
    const db = createTestDatabase();
    const env = workerEnvWithStoringCache(db);
    const statuses: number[] = [];
    function subscribeFrom(ip: string, name: string): Promise<Response> {
      return call(env, 'POST', '/subscribe', {
        ip,
        body: JSON.stringify({ endpoint: `${FCM}/${name}`, p256dh: 'p256dh', auth_key: 'auth' }),
      });
    }
    Given('no browser has subscribed to alerts', () => {
      expect(subscriptions(db)).toEqual([]);
    });
    When('one address sends 21 subscribe requests inside an hour', async () => {
      for (let index = 0; index < 21; index += 1) {
        const response = await subscribeFrom('203.0.113.7', `flood-${index}`);
        statuses.push(response.status);
      }
    });
    Then('the first 20 are answered 200 and the last is answered 429', () => {
      expect(statuses.slice(0, 20)).toEqual(Array.from({ length: 20 }, () => 200));
      expect(statuses[20]).toBe(429);
    });
    And('20 subscriptions are stored', () => {
      expect(subscriptions(db)).toHaveLength(20);
    });
    And('a subscribe from another address is still answered 200', async () => {
      const response = await subscribeFrom('203.0.113.8', 'neighbour');
      expect(response.status).toBe(200);
    });
  });

  Scenario('The alert cron reads subscriptions a page at a time', ({ Given, And, When, Then }) => {
    const db = createTestDatabase();
    const total = ALERT_PAGE_SIZE * 2 + 1;
    const pageSizes: number[] = [];
    let forecast = openMeteo({ rossnowlaghDown: false });
    let sent: string[] = [];
    Given('more Donabate subscribers than two pages hold', () => {
      for (let index = 0; index < total; index += 1) {
        seed(db, `${FCM}/page-${String(index).padStart(4, '0')}`, 'donabate');
      }
    });
    And('Donabate has 0.6m waves this afternoon', () => {
      forecast = openMeteo({ rossnowlaghDown: false });
      vi.stubGlobal('fetch', forecast);
      sent = pushServiceAnswering({});
    });
    When('the alert cron runs at noon', async () => {
      atNoonOnThe4th();
      const counting: TestDatabase = {
        ...db,
        prepare: (query) => {
          const prepared = db.prepare(query);
          const count = (statement: ReturnType<TestDatabase['prepare']>) => ({
            ...statement,
            bind: (...values: unknown[]) => count(statement.bind(...values)),
            all: async () => {
              const result = await statement.all();
              pageSizes.push(result.results.length);
              return result;
            },
          });
          return count(prepared);
        },
      };
      await runCron(workerEnv(counting));
    });
    Then('every subscriber is sent one alert', () => {
      expect(sent).toHaveLength(total);
      expect(new Set(sent).size).toBe(total);
      expect(subscriptions(db).every((row) => row.last_alerted_at !== null)).toBe(true);
    });
    And('no query returned more than one page of subscriptions', () => {
      expect(pageSizes).toEqual([ALERT_PAGE_SIZE, ALERT_PAGE_SIZE, 1]);
    });
    And('the Donabate forecast was fetched once', () => {
      const marineCalls = forecast.mock.calls.filter(
        ([input]) => requestUrl(input).hostname === 'marine-api.open-meteo.com'
      );
      expect(marineCalls).toHaveLength(1);
    });
  });

  Scenario(
    "One spot's failing forecast does not stop the alerts for another",
    ({ Given, And, When, Then }) => {
      const db = createTestDatabase();
      let sent: string[] = [];
      Given('a Rossnowlagh subscriber stored before a Donabate subscriber', () => {
        seed(db, `${FCM}/rossnowlagh`, 'rossnowlagh');
        seed(db, `${FCM}/donabate`, 'donabate');
      });
      And('the Rossnowlagh forecast fails and Donabate has 0.6m waves this afternoon', () => {
        vi.stubGlobal('fetch', openMeteo({ rossnowlaghDown: true }));
        sent = pushServiceAnswering({});
      });
      When('the alert cron runs at noon', async () => {
        atNoonOnThe4th();
        await runCron(workerEnv(db));
      });
      Then('only the Donabate subscriber is sent an alert', () => {
        expect(sent).toEqual([`${FCM}/donabate`]);
      });
      And('the Donabate subscriber is marked as alerted', () => {
        const [donabate, rossnowlagh] = subscriptions(db);
        expect(donabate?.last_alerted_at).not.toBeNull();
        expect(rossnowlagh?.last_alerted_at).toBeNull();
      });
    }
  );

  Scenario('A subscriber still cooling down is not alerted again', ({ Given, And, When, Then }) => {
    const db = createTestDatabase();
    let sent: string[] = [];
    Given('a Donabate subscriber alerted 13 hours ago and one never alerted', () => {
      seed(db, `${FCM}/cooling`, 'donabate', '2026-07-03 22:00:00');
      seed(db, `${FCM}/fresh`, 'donabate');
    });
    And('Donabate has 0.6m waves this afternoon', () => {
      vi.stubGlobal('fetch', openMeteo({ rossnowlaghDown: false }));
      sent = pushServiceAnswering({});
    });
    When('the alert cron runs at noon', async () => {
      atNoonOnThe4th();
      await runCron(workerEnv(db));
    });
    Then('only the subscriber never alerted is sent an alert', () => {
      expect(sent).toEqual([`${FCM}/fresh`]);
      expect(subscriptions(db)[0]?.last_alerted_at).toBe('2026-07-03 22:00:00');
    });
  });

  Scenario(
    'A subscription the push service has dropped is deleted',
    ({ Given, And, When, Then }) => {
      const db = createTestDatabase();
      let sent: string[] = [];
      const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      Given(
        'two Donabate subscribers whose push service answers 410 for one and 500 for the other',
        () => {
          seed(db, `${FCM}/gone`, 'donabate');
          seed(db, `${FCM}/flaky`, 'donabate');
          sent = pushServiceAnswering({ [`${FCM}/gone`]: 410, [`${FCM}/flaky`]: 500 });
        }
      );
      And('Donabate has 0.6m waves this afternoon', () => {
        vi.stubGlobal('fetch', openMeteo({ rossnowlaghDown: false }));
      });
      When('the alert cron runs at noon', async () => {
        atNoonOnThe4th();
        await runCron(workerEnv(db));
      });
      Then('the subscription answered 410 is deleted', () => {
        expect(sent).toEqual([`${FCM}/gone`, `${FCM}/flaky`]);
        expect(endpointsOf(db)).not.toContain(`${FCM}/gone`);
      });
      And('the subscription answered 500 is kept', () => {
        expect(endpointsOf(db)).toEqual([`${FCM}/flaky`]);
        expect(subscriptions(db)[0]?.last_alerted_at).toBeNull();
      });
      And('the 500 failure is logged with its status and spot but not the endpoint', () => {
        expect(errors).toHaveBeenCalledTimes(1);
        expect(errors).toHaveBeenCalledWith('alert push failed', {
          status: 500,
          spot: 'donabate',
        });
        expect(JSON.stringify(errors.mock.calls)).not.toContain(FCM);
        errors.mockRestore();
      });
    }
  );

  ScenarioOutline(
    'Paused alerts send nothing and keep every subscription',
    ({ Given, And, When, Then }, variables) => {
      const db = createTestDatabase();
      let sent: string[] = [];
      Given('a Donabate subscriber never alerted', () => {
        seed(db, `${FCM}/paused`, 'donabate');
      });
      And('Donabate has 0.6m waves this afternoon', () => {
        vi.stubGlobal('fetch', openMeteo({ rossnowlaghDown: false }));
        sent = pushServiceAnswering({});
      });
      When('the alert cron runs at noon with alerts set to <setting>', async () => {
        atNoonOnThe4th();
        const setting = variables['setting'];
        await runCron(workerEnv(db, setting === 'unset' ? null : setting));
      });
      Then('no alert is sent', () => {
        expect(sent).toEqual([]);
        expect(push.sendNotification).not.toHaveBeenCalled();
      });
      And('the subscription is kept and not marked as alerted', () => {
        expect(endpointsOf(db)).toEqual([`${FCM}/paused`]);
        expect(subscriptions(db)[0]?.last_alerted_at).toBeNull();
      });
    }
  );
  Scenario(
    'The alert sent states the forecast hour and no verdict',
    ({ Given, And, When, Then }) => {
      const db = createTestDatabase();
      const payloads: unknown[] = [];
      Given('a Donabate subscriber never alerted', () => {
        seed(db, `${FCM}/facts`, 'donabate');
      });
      And('Donabate has 0.6m waves this afternoon', () => {
        vi.stubGlobal('fetch', openMeteo({ rossnowlaghDown: false }));
        pushServiceAnswering({}, payloads);
      });
      When('the alert cron runs at noon', async () => {
        atNoonOnThe4th();
        await runCron(workerEnv(db));
      });
      Then('the alert names Donabate and the first afternoon hour in local time', () => {
        expect(payloads).toHaveLength(1);
        const [payload] = payloads;
        if (!isPushPayload(payload)) throw new Error('payload is not a title and body');
        expect(payload.title).toBe('Donabate · Sat 14:00');
      });
      And('the alert states the waves and wind and says it is not advice', () => {
        const [payload] = payloads;
        if (!isPushPayload(payload)) throw new Error('payload is not a title and body');
        expect(payload.body).toBe(
          'Forecast: waves 0.6m @ 5s, wind 12km/h WSW, offshore. Open-water estimate, not advice.'
        );
      });
      And('the alert has no verdict, recommendation or board', () => {
        const [payload] = payloads;
        if (!isPushPayload(payload)) throw new Error('payload is not a title and body');
        expect(payload.title).not.toMatch(VERDICT_WORDS);
        expect(payload.body).not.toMatch(VERDICT_WORDS);
      });
    }
  );

  Scenario("Each subscriber's own limits decide the alert", ({ Given, And, When, Then }) => {
    const db = createTestDatabase();
    let sent: string[] = [];
    Given('a Donabate subscriber asking for 0.5m waves and one asking for 0.8m waves', () => {
      seed(db, `${FCM}/half`, 'donabate', undefined, { minWaveM: 0.5 });
      seed(db, `${FCM}/higher`, 'donabate', undefined, { minWaveM: 0.8 });
    });
    And('Donabate has 0.6m waves this afternoon', () => {
      vi.stubGlobal('fetch', openMeteo({ rossnowlaghDown: false }));
      sent = pushServiceAnswering({});
    });
    When('the alert cron runs at noon', async () => {
      atNoonOnThe4th();
      await runCron(workerEnv(db));
    });
    Then('only the subscriber asking for 0.5m waves is sent an alert', () => {
      expect(sent).toEqual([`${FCM}/half`]);
    });
    And('the subscriber asking for 0.8m waves is not marked as alerted', () => {
      const [half, higher] = subscriptions(db);
      expect(half?.last_alerted_at).not.toBeNull();
      expect(higher?.last_alerted_at).toBeNull();
    });
  });

  Scenario(
    'A subscriber whose wind limit the forecast exceeds is not alerted',
    ({ Given, And, When, Then }) => {
      const db = createTestDatabase();
      let sent: string[] = [];
      Given('a Donabate subscriber asking for wind of at most 10km/h', () => {
        seed(db, `${FCM}/calm`, 'donabate', undefined, { maxWindKmh: 10 });
      });
      And('Donabate has 0.6m waves this afternoon', () => {
        vi.stubGlobal('fetch', openMeteo({ rossnowlaghDown: false }));
        sent = pushServiceAnswering({});
      });
      When('the alert cron runs at noon', async () => {
        atNoonOnThe4th();
        await runCron(workerEnv(db));
      });
      Then('no alert is sent', () => {
        expect(sent).toEqual([]);
      });
    }
  );
  Scenario('A browser reads back what is stored for its endpoint', ({ Given, When, Then, And }) => {
    const db = createTestDatabase();
    let response: Response | undefined;
    Given('a Rossnowlagh subscriber asking for 0.8m waves and 20km/h wind', () => {
      seed(db, `${FCM}/stored`, 'rossnowlagh', undefined, { minWaveM: 0.8, maxWindKmh: 20 });
    });
    When('https://www.tonnta.surf asks what is stored for that endpoint', async () => {
      response = await call(workerEnv(db), 'POST', '/subscription', {
        origin: WWW,
        body: JSON.stringify({ endpoint: `${FCM}/stored` }),
      });
    });
    Then('the worker answers 200 with Rossnowlagh and both limits', async () => {
      expect(response?.status).toBe(200);
      expect(await response?.json()).toEqual({
        spot_id: 'rossnowlagh',
        min_wave_m: 0.8,
        max_wind_kmh: 20,
      });
    });
    And('the response allows https://www.tonnta.surf', () => {
      expect(response?.headers.get('Access-Control-Allow-Origin')).toBe(WWW);
    });
  });

  Scenario('An endpoint that is not stored is not found', ({ Given, When, Then }) => {
    const db = createTestDatabase();
    let response: Response | undefined;
    Given('no browser has subscribed to alerts', () => {
      expect(subscriptions(db)).toEqual([]);
    });
    When('a browser asks what is stored for a push service endpoint', async () => {
      response = await call(workerEnv(db), 'POST', '/subscription', {
        body: JSON.stringify({ endpoint: `${FCM}/unknown` }),
      });
    });
    Then('the worker answers 404 with an error body', async () => {
      expect(response?.status).toBe(404);
      expect(await response?.json()).toEqual({ error: 'not found' });
    });
  });

  Scenario('A lookup without a push service endpoint is refused', ({ When, Then }) => {
    const statuses: number[] = [];
    When(
      'a browser asks what is stored for a non push service endpoint and for no endpoint',
      async () => {
        const env = workerEnv(createTestDatabase());
        for (const body of [
          JSON.stringify({ endpoint: 'https://victim.example/hook' }),
          JSON.stringify({}),
          'not json',
        ]) {
          const response = await call(env, 'POST', '/subscription', { body });
          statuses.push(response.status);
        }
      }
    );
    Then('each lookup is answered 400', () => {
      expect(statuses).toEqual([400, 400, 400]);
    });
  });
});
