import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import type { WorkerContext, WorkerEnv } from './index';
import worker from './index';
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

function workerEnv(db: TestDatabase, goAlerts: string | null = 'on'): WorkerEnv {
  return {
    ...(goAlerts === null ? {} : { GO_ALERTS: goAlerts }),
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
}

async function call(
  env: WorkerEnv,
  method: string,
  path: string,
  { origin, body }: CallOptions = {}
): Promise<Response> {
  const headers = new Headers();
  if (origin !== undefined) headers.set('Origin', origin);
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

function seed(db: TestDatabase, endpoint: string, spotId: string, lastAlertedAt?: string): void {
  db.exec(
    `INSERT INTO alert_subscriptions (endpoint, p256dh, auth_key, spot_id, last_alerted_at)
     VALUES ('${endpoint}', 'p256dh', 'auth', '${spotId}', ${lastAlertedAt === undefined ? 'NULL' : `'${lastAlertedAt}'`})`
  );
}

/** Open-Meteo hours on 4 July: flat in the morning, GO from 13:00 to 16:00 UTC. */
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
function pushServiceAnswering(failures: Record<string, number>): string[] {
  const sent: string[] = [];
  push.sendNotification.mockImplementation(async (subscription: { endpoint: string }) => {
    sent.push(subscription.endpoint);
    const statusCode = failures[subscription.endpoint];
    if (statusCode !== undefined) {
      throw Object.assign(new Error('push failed'), { statusCode });
    }
    return { statusCode: 201 };
  });
  return sent;
}

function atNoonOnThe4th(): void {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON_ON_THE_4TH);
}

const FCM = 'https://fcm.googleapis.com/fcm/send';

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
    "One spot's failing forecast does not stop the alerts for another",
    ({ Given, And, When, Then }) => {
      const db = createTestDatabase();
      let sent: string[] = [];
      Given('a Rossnowlagh subscriber stored before a Donabate subscriber', () => {
        seed(db, `${FCM}/rossnowlagh`, 'rossnowlagh');
        seed(db, `${FCM}/donabate`, 'donabate');
      });
      And('the Rossnowlagh forecast fails and Donabate has a GO window this afternoon', () => {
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
    And('Donabate has a GO window this afternoon', () => {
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
      Given(
        'two Donabate subscribers whose push service answers 410 for one and 500 for the other',
        () => {
          seed(db, `${FCM}/gone`, 'donabate');
          seed(db, `${FCM}/flaky`, 'donabate');
          sent = pushServiceAnswering({ [`${FCM}/gone`]: 410, [`${FCM}/flaky`]: 500 });
        }
      );
      And('Donabate has a GO window this afternoon', () => {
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
      And('Donabate has a GO window this afternoon', () => {
        vi.stubGlobal('fetch', openMeteo({ rossnowlaghDown: false }));
        sent = pushServiceAnswering({});
      });
      When('the alert cron runs at noon with GO alerts set to <setting>', async () => {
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
});
