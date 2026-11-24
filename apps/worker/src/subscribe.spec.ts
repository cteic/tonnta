import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { handleSubscribe } from './subscribe';
import type { TestDatabase } from './testing/sqlite-d1';
import { createTestDatabase } from './testing/sqlite-d1';

const feature = await loadFeature('./subscribe.feature');

const CORS = { 'Access-Control-Allow-Origin': 'https://site.test' };

const VALID = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
  p256dh: 'B'.repeat(87),
  auth_key: 'a'.repeat(22),
  spot_id: 'donabate',
  min_wave_m: 0.6,
  max_wind_kmh: 20,
};

function post(body: string, contentType = 'application/json'): Request {
  return new Request('https://worker.test/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });
}

function subscribe(db: TestDatabase, payload: Record<string, unknown>): Promise<Response> {
  return handleSubscribe(post(JSON.stringify({ ...VALID, ...payload })), { DB: db }, CORS);
}

async function pointers(response: Response): Promise<unknown[]> {
  const problem: unknown = await response.json();
  if (typeof problem !== 'object' || problem === null || !('errors' in problem)) return [];
  if (!Array.isArray(problem.errors)) return [];
  return problem.errors.map((error: unknown) =>
    typeof error === 'object' && error !== null && 'pointer' in error ? error.pointer : undefined
  );
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('A browser subscription is stored', ({ When, Then, And }) => {
    const db = createTestDatabase();
    let response: Response | undefined;
    When('a browser posts a valid subscription', async () => {
      response = await subscribe(db, {});
    });
    Then('the reply is 200', () => {
      expect(response?.status).toBe(200);
      expect(response?.headers.get('Access-Control-Allow-Origin')).toBe('https://site.test');
    });
    And('the subscription is stored with its thresholds', () => {
      expect(
        db.query('SELECT endpoint, spot_id, min_wave_m, max_wind_kmh FROM alert_subscriptions')
      ).toEqual([
        { endpoint: VALID.endpoint, spot_id: 'donabate', min_wave_m: 0.6, max_wind_kmh: 20 },
      ]);
    });
  });

  Scenario('A threshold outside the sane range is refused', ({ When, Then, And }) => {
    const db = createTestDatabase();
    let response: Response | undefined;
    When('a subscription arrives with a negative wave threshold', async () => {
      response = await subscribe(db, { min_wave_m: -5 });
    });
    Then('the reply is 422 and names the field', async () => {
      expect(response?.status).toBe(422);
      expect(response?.headers.get('Content-Type')).toBe('application/problem+json');
      expect(response === undefined ? [] : await pointers(response)).toEqual(['#/min_wave_m']);
    });
    And('nothing is stored', () => {
      expect(db.query('SELECT endpoint FROM alert_subscriptions')).toEqual([]);
    });
  });

  Scenario(
    'A spot of the wrong type is refused, not replaced by the default',
    ({ When, Then, And }) => {
      const db = createTestDatabase();
      let response: Response | undefined;
      When('a subscription arrives with a number for the spot', async () => {
        response = await subscribe(db, { spot_id: 42 });
      });
      Then('the reply is 422 and names the field', async () => {
        expect(response?.status).toBe(422);
        expect(response === undefined ? [] : await pointers(response)).toEqual(['#/spot_id']);
      });
      And('nothing is stored', () => {
        expect(db.query('SELECT endpoint FROM alert_subscriptions')).toEqual([]);
      });
    }
  );

  Scenario('Keys that are not push keys are refused', ({ When, Then, And }) => {
    const db = createTestDatabase();
    let response: Response | undefined;
    When('a subscription arrives with a megabyte-long key', async () => {
      response = await subscribe(db, { p256dh: 'B'.repeat(1024 * 1024) });
    });
    Then('the reply is 413', () => {
      expect(response?.status).toBe(413);
    });
    And('nothing is stored', () => {
      expect(db.query('SELECT endpoint FROM alert_subscriptions')).toEqual([]);
    });
  });

  Scenario('A field the worker does not know is refused', ({ When, Then, And }) => {
    const db = createTestDatabase();
    let response: Response | undefined;
    When('a subscription arrives with an entitlement email field', async () => {
      response = await subscribe(db, { entitlement_email: 'buyer@example.com' });
    });
    Then('the reply is 422 and names the field', async () => {
      expect(response?.status).toBe(422);
      expect(response === undefined ? [] : await pointers(response)).toEqual([
        '#/entitlement_email',
      ]);
    });
    And('nothing is stored', () => {
      expect(db.query('SELECT endpoint FROM alert_subscriptions')).toEqual([]);
    });
  });

  Scenario('A form post is refused', ({ When, Then, And }) => {
    const db = createTestDatabase();
    let response: Response | undefined;
    When('a subscription arrives as a form post', async () => {
      response = await handleSubscribe(post(JSON.stringify(VALID), 'text/plain'), { DB: db }, CORS);
    });
    Then('the reply is 415', () => {
      expect(response?.status).toBe(415);
    });
    And('nothing is stored', () => {
      expect(db.query('SELECT endpoint FROM alert_subscriptions')).toEqual([]);
    });
  });

  Scenario('An error reply never repeats the rejected value', ({ When, Then }) => {
    const db = createTestDatabase();
    let text = '';
    When('a subscription arrives with a secret where the key belongs', async () => {
      const response = await subscribe(db, { auth_key: 'not a key: hunter2-secret' });
      text = await response.text();
    });
    Then('the reply does not contain the secret', () => {
      expect(text).toContain('#/auth_key');
      expect(text).not.toContain('hunter2-secret');
    });
  });
});
