import webPush from 'web-push';

import { fetchHourlyConditions, getSpot, isRecord } from '@tonnta/data';
import type { HourlyConditions, Spot } from '@tonnta/types';

import {
  alertMessage,
  firstMatchingHour,
  isCoolingDown,
  isPushServiceEndpoint,
  parseUnsubscribeEndpoint,
} from './alerts';
import { handleConditions } from './conditions';
import type { ConditionsCache } from './conditions';
import { allowedOrigins, withCors } from './cors';
import { handleForecast } from './forecast';
import { handleLive } from './live';
import type { LiveCache } from './live';
import { handleConfirm, handleFounderCount, handleRestore } from './pro';
import type { SqlStatement } from './pro';
import { isRateLimited } from './rate-limit';
import type { RateLimit, RateLimitStore } from './rate-limit';
import { handleSwellMap, isSwellMapPath } from './swell-map';
import type { SwellMapBucket } from './swell-map';

export interface Env {
  CACHE: KVNamespace;
  DB: D1Database;
  SITE_ORIGIN: string;
  /** Further origins allowed to call the alert endpoints, comma-separated. */
  ALLOWED_ORIGINS?: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
  /** Optional until email restore goes live — dev falls back to console. */
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  /** Swell map data images, written by the scheduled encoder job. */
  SWELL_MAP?: R2Bucket;
  /**
   * "on" sends the hourly facts alerts. Anything else, or unset, pauses them
   * and keeps every subscription stored.
   */
  ALERTS?: string;
}

export interface WorkerStatement extends SqlStatement {
  bind(...values: unknown[]): WorkerStatement;
  all(): Promise<{ results: Record<string, unknown>[] }>;
}

export interface WorkerDatabase {
  prepare(query: string): WorkerStatement;
}

export interface WorkerEnv extends Omit<Env, 'CACHE' | 'DB' | 'SWELL_MAP'> {
  CACHE: ConditionsCache & LiveCache & RateLimitStore;
  DB: WorkerDatabase;
  SWELL_MAP?: SwellMapBucket;
}

export interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface SubscriptionRow {
  row_id: number;
  endpoint: string;
  p256dh: string;
  auth_key: string;
  spot_id: string;
  min_wave_m: number;
  max_wind_kmh: number;
  last_alerted_at: string | null;
}

function isSubscriptionRow(
  row: Record<string, unknown>
): row is Record<string, unknown> & SubscriptionRow {
  return (
    typeof row.row_id === 'number' &&
    typeof row.endpoint === 'string' &&
    typeof row.p256dh === 'string' &&
    typeof row.auth_key === 'string' &&
    typeof row.spot_id === 'string' &&
    typeof row.min_wave_m === 'number' &&
    typeof row.max_wind_kmh === 'number' &&
    (row.last_alerted_at === null || typeof row.last_alerted_at === 'string')
  );
}

function corsHeaders(env: WorkerEnv): HeadersInit {
  return {
    'Access-Control-Allow-Origin': env.SITE_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function json(body: unknown, status: number, env: WorkerEnv): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(env) },
  });
}

interface SubscribePayload {
  endpoint: string;
  p256dh: string;
  auth_key: string;
  spot_id?: string;
  min_wave_m?: number;
  max_wind_kmh?: number;
}

/** One browser re-subscribes when it changes beach or limits, so the limit leaves room for that. */
const SUBSCRIBE_RATE: RateLimit = { scope: 'subscribe', limit: 20, windowSeconds: 3600 };

/** Longer than any push service endpoint in use, and short enough to bound a row. */
const MAX_ENDPOINT_LENGTH = 2048;
/** A P-256 public key is 65 bytes: 87 characters as base64url, 88 with padding. */
const MAX_P256DH_LENGTH = 96;
/** The auth secret is 16 bytes: 22 characters as base64url, 24 with padding. */
const MAX_AUTH_KEY_LENGTH = 32;

/** The limits a stored subscription may hold. The alert card offers values inside both. */
const WAVE_LIMIT_RANGE_M = { min: 0.1, max: 5 };
const WIND_LIMIT_RANGE_KMH = { min: 5, max: 100 };

function clamp(value: number, { min, max }: { min: number; max: number }): number {
  return Math.min(Math.max(value, min), max);
}

function parseSubscribeBody(payload: unknown): SubscribePayload | undefined {
  if (!isRecord(payload)) return undefined;
  const endpoint = payload.endpoint;
  const p256dh = payload.p256dh;
  const authKey = payload.auth_key;
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof authKey !== 'string') {
    return undefined;
  }
  if (endpoint.length > MAX_ENDPOINT_LENGTH || !isPushServiceEndpoint(endpoint)) return undefined;
  if (p256dh.length === 0 || p256dh.length > MAX_P256DH_LENGTH) return undefined;
  if (authKey.length === 0 || authKey.length > MAX_AUTH_KEY_LENGTH) return undefined;
  const row: SubscribePayload = { endpoint, p256dh, auth_key: authKey };
  if (typeof payload.spot_id === 'string') {
    if (getSpot(payload.spot_id) === undefined) return undefined;
    row.spot_id = payload.spot_id;
  }
  if (typeof payload.min_wave_m === 'number') {
    row.min_wave_m = clamp(payload.min_wave_m, WAVE_LIMIT_RANGE_M);
  }
  if (typeof payload.max_wind_kmh === 'number') {
    row.max_wind_kmh = clamp(payload.max_wind_kmh, WIND_LIMIT_RANGE_KMH);
  }
  return row;
}

async function handleSubscribe(request: Request, env: WorkerEnv): Promise<Response> {
  if (await isRateLimited(request, env.CACHE, SUBSCRIBE_RATE)) {
    return json({ error: 'Too many subscribe requests. Try again in an hour.' }, 429, env);
  }
  const body = parseSubscribeBody(await request.json().catch(() => undefined));
  if (body === undefined) {
    return json(
      {
        error:
          'endpoint (an https push service URL), p256dh and auth_key are required and length-limited, and spot_id must be a known spot',
      },
      400,
      env
    );
  }
  await env.DB.prepare(
    `INSERT INTO alert_subscriptions (endpoint, p256dh, auth_key, spot_id, min_wave_m, max_wind_kmh)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT(endpoint) DO UPDATE SET
       p256dh = ?2, auth_key = ?3, spot_id = ?4, min_wave_m = ?5, max_wind_kmh = ?6`
  )
    .bind(
      body.endpoint,
      body.p256dh,
      body.auth_key,
      body.spot_id ?? 'donabate',
      body.min_wave_m ?? 0.4,
      body.max_wind_kmh ?? 25
    )
    .run();
  return json({ ok: true }, 200, env);
}

async function handleUnsubscribe(request: Request, env: WorkerEnv): Promise<Response> {
  const endpoint = parseUnsubscribeEndpoint(await request.json().catch(() => undefined));
  if (endpoint === undefined) {
    return json({ error: 'endpoint is required' }, 400, env);
  }
  await env.DB.prepare('DELETE FROM alert_subscriptions WHERE endpoint = ?1').bind(endpoint).run();
  return json({ ok: true }, 200, env);
}

/**
 * `POST /subscription` tells a browser what is stored for its push endpoint,
 * so the card shows the beach and limits the worker will use. POST keeps the
 * endpoint out of URLs and logs.
 */
async function handleSubscriptionLookup(request: Request, env: WorkerEnv): Promise<Response> {
  const endpoint = parseUnsubscribeEndpoint(await request.json().catch(() => undefined));
  if (endpoint === undefined || !isPushServiceEndpoint(endpoint)) {
    return json({ error: 'endpoint (an https push service URL) is required' }, 400, env);
  }
  const { results } = await env.DB.prepare(
    'SELECT spot_id, min_wave_m, max_wind_kmh FROM alert_subscriptions WHERE endpoint = ?1'
  )
    .bind(endpoint)
    .all();
  const [row] = results;
  if (
    row === undefined ||
    typeof row.spot_id !== 'string' ||
    typeof row.min_wave_m !== 'number' ||
    typeof row.max_wind_kmh !== 'number'
  ) {
    return json({ error: 'not found' }, 404, env);
  }
  return json(
    { spot_id: row.spot_id, min_wave_m: row.min_wave_m, max_wind_kmh: row.max_wind_kmh },
    200,
    env
  );
}

/** Subscriptions read per query, so one cron run never loads the whole table. */
export const ALERT_PAGE_SIZE = 200;

interface SubscriptionPage {
  rows: SubscriptionRow[];
  /** The row to read after next, or undefined once the table is exhausted. */
  nextAfterRowId: number | undefined;
}

async function readSubscriptionPage(env: WorkerEnv, afterRowId: number): Promise<SubscriptionPage> {
  const { results } = await env.DB.prepare(
    `SELECT rowid AS row_id, endpoint, p256dh, auth_key, spot_id, min_wave_m, max_wind_kmh, last_alerted_at
     FROM alert_subscriptions WHERE rowid > ?1 ORDER BY rowid LIMIT ?2`
  )
    .bind(afterRowId, ALERT_PAGE_SIZE)
    .all();
  const lastRowId = results.at(-1)?.row_id;
  return {
    rows: results.filter(isSubscriptionRow),
    nextAfterRowId:
      results.length === ALERT_PAGE_SIZE && typeof lastRowId === 'number' ? lastRowId : undefined,
  };
}

async function alertSubscriber(
  env: WorkerEnv,
  subscriber: SubscriptionRow,
  spot: Spot,
  hours: HourlyConditions[],
  now: number
): Promise<void> {
  if (isCoolingDown(subscriber.last_alerted_at, now)) return;
  const hour = firstMatchingHour(hours, spot, now, {
    minWaveM: subscriber.min_wave_m,
    maxWindKmh: subscriber.max_wind_kmh,
  });
  if (hour === undefined) return;
  const { title, body, url } = alertMessage(hour, spot);

  try {
    await webPush.sendNotification(
      {
        endpoint: subscriber.endpoint,
        keys: { p256dh: subscriber.p256dh, auth: subscriber.auth_key },
      },
      JSON.stringify({ title, body, url })
    );
    await env.DB.prepare(
      "UPDATE alert_subscriptions SET last_alerted_at = datetime('now') WHERE endpoint = ?1"
    )
      .bind(subscriber.endpoint)
      .run();
  } catch (error) {
    let status: number | undefined;
    if (typeof error === 'object' && error !== null && 'statusCode' in error) {
      const raw = error.statusCode;
      status = typeof raw === 'number' ? raw : undefined;
    }
    if (status === 404 || status === 410) {
      await env.DB.prepare('DELETE FROM alert_subscriptions WHERE endpoint = ?1')
        .bind(subscriber.endpoint)
        .run();
    } else {
      // Name the status and spot only: the endpoint and keys identify a device.
      console.error('alert push failed', { status: status ?? 'none', spot: spot.id });
    }
  }
}

async function checkAndAlert(env: WorkerEnv): Promise<void> {
  const now = Date.now();
  // One forecast fetch per spot for the whole run. `null` marks a spot whose fetch failed.
  const forecasts = new Map<string, HourlyConditions[] | null>();
  let vapidSet = false;
  let afterRowId = 0;

  for (;;) {
    const page = await readSubscriptionPage(env, afterRowId);

    if (!vapidSet && page.rows.length > 0) {
      webPush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
      vapidSet = true;
    }

    for (const subscriber of page.rows) {
      const spot: Spot | undefined = getSpot(subscriber.spot_id);
      if (spot === undefined) continue;

      let hours = forecasts.get(spot.id);
      if (hours === undefined) {
        try {
          hours = await fetchHourlyConditions(spot);
        } catch {
          // One spot's forecast failing must not cost every later spot its alerts.
          hours = null;
        }
        forecasts.set(spot.id, hours);
      }
      if (hours === null) continue;

      await alertSubscriber(env, subscriber, spot, hours, now);
    }

    if (page.nextAfterRowId === undefined) return;
    afterRowId = page.nextAfterRowId;
  }
}

async function route(request: Request, env: WorkerEnv, ctx: WorkerContext): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(env) });
  }
  if (url.pathname === '/health') {
    return json({ ok: true }, 200, env);
  }
  if (url.pathname === '/forecast' && request.method === 'GET') {
    return handleForecast(url, env.CACHE);
  }
  // `/verdict` is the schema version 2 path. It now serves the same v3 facts,
  // which an older v2 decoder rejects and shows as unavailable.
  if ((url.pathname === '/conditions' || url.pathname === '/verdict') && request.method === 'GET') {
    return handleConditions(url, env.CACHE);
  }
  if (url.pathname === '/subscribe' && request.method === 'POST') {
    return handleSubscribe(request, env);
  }
  if (url.pathname === '/subscribe' && request.method === 'DELETE') {
    return handleUnsubscribe(request, env);
  }
  if (url.pathname === '/subscription' && request.method === 'POST') {
    return handleSubscriptionLookup(request, env);
  }
  if (url.pathname === '/live' && request.method === 'GET') {
    return handleLive(url, env.CACHE, (promise) => ctx.waitUntil(promise));
  }
  if (isSwellMapPath(url.pathname) && request.method === 'GET') {
    return handleSwellMap(url.pathname, env.SWELL_MAP);
  }
  const respond = (body: unknown, status: number): Response => json(body, status, env);
  if (url.pathname === '/pro/founder-count' && request.method === 'GET') {
    return handleFounderCount(env, respond);
  }
  if (url.pathname === '/pro/restore' && request.method === 'POST') {
    return handleRestore(request, env, respond);
  }
  if (url.pathname === '/pro/confirm' && request.method === 'GET') {
    return handleConfirm(request, env, respond);
  }
  return json({ error: 'not found' }, 404, env);
}

const worker = {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerContext): Promise<Response> {
    return withCors(
      await route(request, env, ctx),
      request.headers.get('Origin'),
      allowedOrigins(env.SITE_ORIGIN, env.ALLOWED_ORIGINS)
    );
  },

  async scheduled(_event: unknown, env: WorkerEnv, ctx: WorkerContext): Promise<void> {
    if (env.ALERTS !== 'on') return;
    ctx.waitUntil(checkAndAlert(env));
  },
} satisfies ExportedHandler<Env>;

export default worker;
