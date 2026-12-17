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
  CACHE: ConditionsCache & LiveCache;
  DB: WorkerDatabase;
  SWELL_MAP?: SwellMapBucket;
}

export interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface SubscriptionRow {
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

function parseSubscribeBody(payload: unknown): SubscribePayload | undefined {
  if (!isRecord(payload)) return undefined;
  const endpoint = payload.endpoint;
  const p256dh = payload.p256dh;
  const authKey = payload.auth_key;
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof authKey !== 'string') {
    return undefined;
  }
  if (!isPushServiceEndpoint(endpoint)) return undefined;
  const row: SubscribePayload = { endpoint, p256dh, auth_key: authKey };
  if (typeof payload.spot_id === 'string') {
    if (getSpot(payload.spot_id) === undefined) return undefined;
    row.spot_id = payload.spot_id;
  }
  if (typeof payload.min_wave_m === 'number') row.min_wave_m = payload.min_wave_m;
  if (typeof payload.max_wind_kmh === 'number') row.max_wind_kmh = payload.max_wind_kmh;
  return row;
}

async function handleSubscribe(request: Request, env: WorkerEnv): Promise<Response> {
  const body = parseSubscribeBody(await request.json().catch(() => undefined));
  if (body === undefined) {
    return json(
      {
        error:
          'endpoint (an https push service URL), p256dh and auth_key are required, and spot_id must be a known spot',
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

async function checkAndAlert(env: WorkerEnv): Promise<void> {
  const { results } = await env.DB.prepare(
    'SELECT endpoint, p256dh, auth_key, spot_id, min_wave_m, max_wind_kmh, last_alerted_at FROM alert_subscriptions'
  ).all();
  const rows = results.filter(isSubscriptionRow);

  if (rows.length === 0) return;

  const bySpot = new Map<string, SubscriptionRow[]>();
  for (const row of rows) {
    const bucket = bySpot.get(row.spot_id) ?? [];
    bucket.push(row);
    bySpot.set(row.spot_id, bucket);
  }

  webPush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  const now = Date.now();

  for (const [spotId, subscribers] of bySpot) {
    const spot: Spot | undefined = getSpot(spotId);
    if (spot === undefined) continue;

    let hours: HourlyConditions[];
    try {
      hours = await fetchHourlyConditions(spot);
    } catch {
      // One spot's forecast failing must not cost every later spot its alerts.
      continue;
    }
    for (const subscriber of subscribers) {
      if (isCoolingDown(subscriber.last_alerted_at, now)) continue;
      const hour = firstMatchingHour(hours, spot, now, {
        minWaveM: subscriber.min_wave_m,
        maxWindKmh: subscriber.max_wind_kmh,
      });
      if (hour === undefined) continue;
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
