import {
  DEFAULT_SPOT_ID,
  fetchHourlyConditions,
  getSpot,
  parseForecastPayload,
} from '@tonnta/data';
import type { ForecastPayload } from '@tonnta/data';
import type { Spot } from '@tonnta/types';

import type { ConditionsCache } from './conditions';

/** Open-Meteo refreshes hourly; 15 minutes keeps a phone's view close to it. */
const CACHE_TTL_S = 15 * 60;

/** How long phones and the edge may reuse one answer. */
const MAX_AGE_S = 300;

function cacheKey(spotId: string, now: number): string {
  return `forecast:v2:${spotId}:${new Date(now).toISOString().slice(0, 13)}`;
}

async function readCached(
  cache: ConditionsCache,
  key: string,
  spotId: string,
  now: number
): Promise<ForecastPayload | undefined> {
  try {
    const raw = await cache.get(key);
    if (raw === null) return undefined;
    const payload = parseForecastPayload(JSON.parse(raw), spotId);
    if (payload === undefined) return undefined;
    // The store is asked to drop an answer after CACHE_TTL_S. One that outlives it is not served.
    const ageMs = now - Date.parse(payload.generatedAt);
    return ageMs >= 0 && ageMs < CACHE_TTL_S * 1000 ? payload : undefined;
  } catch {
    return undefined;
  }
}

/** The spot's forecast hours, from the cache when fresh, otherwise from Open-Meteo. */
export async function forecastPayload(
  spot: Spot,
  cache: ConditionsCache,
  now: number = Date.now(),
  fetchImpl: typeof fetch = fetch
): Promise<ForecastPayload> {
  const key = cacheKey(spot.id, now);
  const cached = await readCached(cache, key, spot.id, now);
  if (cached !== undefined) return cached;

  const hours = await fetchHourlyConditions(spot, fetchImpl, { includeSwells: true });
  if (hours.length === 0) throw new Error('No forecast hours');
  const payload: ForecastPayload = {
    spotId: spot.id,
    generatedAt: new Date(now).toISOString(),
    hours,
  };
  try {
    await cache.put(key, JSON.stringify(payload), { expirationTtl: CACHE_TTL_S });
  } catch {
    // A failed cache write costs one extra upstream fetch next time, nothing more.
  }
  return payload;
}

function respond(body: unknown, status: number, maxAgeS: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': maxAgeS > 0 ? `public, max-age=${maxAgeS}` : 'no-store',
    },
  });
}

/** `GET /forecast?spot=<id>`: the spot's Open-Meteo hours, cached at the edge. */
export async function handleForecast(
  url: URL,
  cache: ConditionsCache,
  now?: number,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  const spot = getSpot(url.searchParams.get('spot') ?? DEFAULT_SPOT_ID);
  if (spot === undefined) return respond({ error: 'unknown spot' }, 404, 0);
  try {
    return respond(
      await forecastPayload(spot, cache, now ?? Date.now(), fetchImpl),
      200,
      MAX_AGE_S
    );
  } catch {
    return respond({ error: 'forecast unavailable' }, 502, 0);
  }
}
