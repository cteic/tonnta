import {
  buildConditionsTimeline,
  DEFAULT_SPOT_ID,
  fetchHourlyConditions,
  getSpot,
  isConditionsTimeline,
  isDaylightHour,
  isForecastFresh,
} from '@tonnta/data';
import type { ConditionsTimeline } from '@tonnta/data';
import type { Spot } from '@tonnta/types';

/**
 * Hourly conditions timeline for one spot (schema version 3): the current
 * hour and the ones after it, as plain wave, wind and sea facts. This is what
 * the home-screen widgets read. It carries no verdict, reason, board or
 * window.
 */

/** KV entries outlive one forecast hour by a little; the key carries the hour. */
const CACHE_TTL_S = 15 * 60;

const HOUR_MS = 60 * 60 * 1000;

export interface ConditionsCache {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}

export function cacheKey(spotId: string, now: number): string {
  // A new prefix per schema, so a cached v2 verdict payload is never read as v3.
  return `conditions:v3:${spotId}:${new Date(now).toISOString().slice(0, 13)}`;
}

async function readCached(
  cache: ConditionsCache,
  key: string
): Promise<ConditionsTimeline | undefined> {
  try {
    const raw = await cache.get(key);
    if (raw === null) return undefined;
    const parsed: unknown = JSON.parse(raw);
    return isConditionsTimeline(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export async function conditionsTimeline(
  spot: Spot,
  cache: ConditionsCache,
  now: number = Date.now(),
  fetchImpl: typeof fetch = fetch
): Promise<ConditionsTimeline> {
  const key = cacheKey(spot.id, now);
  const cached = await readCached(cache, key);
  if (
    cached !== undefined &&
    cached.spot.id === spot.id &&
    isForecastFresh(Date.parse(cached.generatedAt), now) &&
    cached.hours.some(
      (hour) => Date.parse(hour.time) <= now && Date.parse(hour.validUntil) > now
    ) &&
    cached.hours.every((hour) => hour.daylight === isDaylightHour(hour.time, spot))
  )
    return cached;

  const timeline = buildConditionsTimeline(await fetchHourlyConditions(spot, fetchImpl), spot, now);
  if (timeline.hours.length === 0) throw new Error('No current forecast coverage');
  if (!isConditionsTimeline(timeline)) throw new Error('Built timeline fails the v3 contract');
  try {
    await cache.put(key, JSON.stringify(timeline), { expirationTtl: CACHE_TTL_S });
  } catch {
    // A failed cache write costs one extra upstream fetch next time, nothing more.
  }
  return timeline;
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

/** `GET /conditions?spot=<id>` (and the older `/verdict` path): defaults to the launch spot. */
export async function handleConditions(
  url: URL,
  cache: ConditionsCache,
  now?: number,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  const spot = getSpot(url.searchParams.get('spot') ?? DEFAULT_SPOT_ID);
  if (spot === undefined) {
    return respond({ error: 'unknown spot' }, 404, 0);
  }
  try {
    const timeline = await conditionsTimeline(spot, cache, now ?? Date.now(), fetchImpl);
    const completedAt = now ?? Date.now();
    timeline.hours = timeline.hours.filter((hour) => Date.parse(hour.validUntil) > completedAt);
    if (
      !isForecastFresh(Date.parse(timeline.generatedAt), completedAt) ||
      !timeline.hours.some((hour) => Date.parse(hour.time) <= completedAt)
    )
      throw new Error('No fresh current forecast coverage at response completion');
    const expires = Math.min(
      Math.floor(completedAt / HOUR_MS) * HOUR_MS + HOUR_MS,
      Date.parse(timeline.generatedAt) + HOUR_MS
    );
    return respond(
      timeline,
      200,
      Math.max(0, Math.min(300, Math.floor((expires - completedAt) / 1000)))
    );
  } catch {
    return respond({ error: 'forecast unavailable' }, 502, 0);
  }
}
