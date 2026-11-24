import { parseJsonBody, problemResponse } from '@cteic/validate';
import * as z from 'zod';

import { getSpot } from '@tonnta/data';

import { isPushServiceEndpoint } from './alerts';
import type { SqlDatabase } from './pro';

/** A subscription is three short strings and two numbers. */
const MAX_SUBSCRIBE_BYTES = 4 * 1024;

/** Browser push keys are base64url: letters, digits, `-` and `_`. */
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

function isKnownSpot(id: string): boolean {
  return getSpot(id) !== undefined;
}

export const subscribeBody = {
  endpoint: z
    .string()
    .max(2048)
    .refine(isPushServiceEndpoint, 'Expected an https push service URL'),
  p256dh: z.string().min(80).max(100).regex(BASE64URL, 'Expected a base64url key'),
  auth_key: z.string().min(16).max(32).regex(BASE64URL, 'Expected a base64url key'),
  spot_id: z.string().max(64).refine(isKnownSpot, 'Unknown spot').optional(),
  min_wave_m: z.number().min(0).max(10).optional(),
  max_wind_kmh: z.number().min(0).max(200).optional(),
};

export async function handleSubscribe(
  request: Request,
  env: { DB: SqlDatabase },
  headers: HeadersInit
): Promise<Response> {
  const body = await parseJsonBody(request, subscribeBody, { maxBytes: MAX_SUBSCRIBE_BYTES });
  if (!body.ok) return problemResponse(body.problem, { headers });

  await env.DB.prepare(
    `INSERT INTO alert_subscriptions (endpoint, p256dh, auth_key, spot_id, min_wave_m, max_wind_kmh)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT(endpoint) DO UPDATE SET
       p256dh = ?2, auth_key = ?3, spot_id = ?4, min_wave_m = ?5, max_wind_kmh = ?6`
  )
    .bind(
      body.data.endpoint,
      body.data.p256dh,
      body.data.auth_key,
      body.data.spot_id ?? 'donabate',
      body.data.min_wave_m ?? 0.4,
      body.data.max_wind_kmh ?? 25
    )
    .run();
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Content-Type', 'application/json');
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: responseHeaders });
}
