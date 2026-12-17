import {
  DEFAULT_SPOT_ID,
  formatDayName,
  formatHour,
  isDaylightHour,
  isRecord,
  surfHourFacts,
} from '@tonnta/data';
import type { HourlyConditions, Spot } from '@tonnta/types';

/** Alerts look one day ahead. */
export const ALERT_HORIZON_MS = 24 * 60 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;

/** A subscriber's own limits, as stored with their subscription. */
export interface AlertLimits {
  minWaveM: number;
  maxWindKmh: number;
}

/**
 * The first forecast hour that matches a subscriber's limits: it has not
 * ended, starts within the horizon, lies wholly in daylight, and has waves
 * of at least `minWaveM` and wind of at most `maxWindKmh`. An hour with a
 * missing wave or wind value never matches.
 */
export function firstMatchingHour(
  hours: HourlyConditions[],
  spot: Spot,
  now: number,
  limits: AlertLimits
): HourlyConditions | undefined {
  return hours.find((hour) => {
    const start = Date.parse(hour.time);
    if (!Number.isFinite(start)) return false;
    if (start + HOUR_MS <= now || start - now >= ALERT_HORIZON_MS) return false;
    if (!Number.isFinite(hour.waveHeightM) || !Number.isFinite(hour.windSpeedKmh)) return false;
    if (!isDaylightHour(hour.time, spot)) return false;
    return hour.waveHeightM >= limits.minWaveM && hour.windSpeedKmh <= limits.maxWindKmh;
  });
}

export interface AlertMessage {
  title: string;
  body: string;
  /** The spot's own page on the surf site, opened when the notification is tapped. */
  url: string;
}

/**
 * The push text for one forecast hour: the spot, its local day and clock,
 * and the forecast values. It states facts only, never a verdict.
 */
export function alertMessage(hour: HourlyConditions, spot: Spot): AlertMessage {
  const facts = surfHourFacts(hour);
  return {
    title: `${spot.name} · ${formatDayName(hour.time, spot.timezone)} ${formatHour(hour.time, spot.timezone)}`,
    body:
      `Forecast: waves ${facts.waveHeight} @ ${facts.wavePeriod}, ` +
      `wind ${facts.windSpeed} ${facts.windDirection}, ${facts.windState}. ` +
      'Open-water estimate, not advice.',
    url: spot.id === DEFAULT_SPOT_ID ? '/' : `/s/${encodeURIComponent(spot.id)}`,
  };
}

/** `DELETE /subscribe` needs only the endpoint, unlike a subscribe. */
export function parseUnsubscribeEndpoint(payload: unknown): string | undefined {
  if (!isRecord(payload)) return undefined;
  return typeof payload.endpoint === 'string' && payload.endpoint.length > 0
    ? payload.endpoint
    : undefined;
}

/**
 * Alert a subscription at most once per horizon. A shorter cooldown re-announces
 * an hour that was announced up to a day ahead.
 */
export const ALERT_COOLDOWN_MS = ALERT_HORIZON_MS;

/** `lastAlertedAt` is D1's `datetime('now')`: UTC without a zone suffix. */
export function isCoolingDown(lastAlertedAt: string | null, now: number): boolean {
  if (lastAlertedAt === null) return false;
  const last = Date.parse(`${lastAlertedAt}Z`);
  return Number.isFinite(last) && now - last < ALERT_COOLDOWN_MS;
}

/** Push services browsers use. The cron POSTs to the stored endpoint, so any other host is refused. */
const PUSH_SERVICE_HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
  '.notify.windows.com',
];

export function isPushServiceEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  return PUSH_SERVICE_HOSTS.some((host) =>
    host.startsWith('.') ? url.hostname.endsWith(host) : url.hostname === host
  );
}
