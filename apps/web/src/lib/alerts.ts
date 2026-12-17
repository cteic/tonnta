import { isRecord } from '@tonnta/data';

/**
 * Alert subscription plumbing. The push subscription endpoint is the
 * identity — no accounts. Pure functions live here so the flow is testable
 * without a browser.
 */

export interface AlertThresholds {
  minWaveM: number;
  maxWindKmh: number;
}

export const DEFAULT_ALERT_THRESHOLDS: AlertThresholds = {
  minWaveM: 0.5,
  maxWindKmh: 25,
};

/** The wave limits a visitor can pick, in metres. */
export const WAVE_LIMIT_OPTIONS_M: readonly number[] = [0.3, 0.5, 0.8, 1.0, 1.5];

/** The wind limits a visitor can pick, in km/h. */
export const WIND_LIMIT_OPTIONS_KMH: readonly number[] = [15, 20, 25, 30, 40];

/** Where the card keeps the limits picked on this device. */
export const ALERT_LIMITS_STORAGE_KEY = 'tonnta.alert-limits.v1';

/**
 * The limits stored on this device, or undefined when nothing is stored or
 * the stored value is not a pair of limits the card offers.
 */
export function parseStoredAlertThresholds(raw: string | null): AlertThresholds | undefined {
  if (raw === null) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed)) return undefined;
  const { minWaveM, maxWindKmh } = parsed;
  if (typeof minWaveM !== 'number' || !WAVE_LIMIT_OPTIONS_M.includes(minWaveM)) return undefined;
  if (typeof maxWindKmh !== 'number' || !WIND_LIMIT_OPTIONS_KMH.includes(maxWindKmh)) {
    return undefined;
  }
  return { minWaveM, maxWindKmh };
}

export function serializeAlertThresholds(thresholds: AlertThresholds): string {
  return JSON.stringify({ minWaveM: thresholds.minWaveM, maxWindKmh: thresholds.maxWindKmh });
}

/** "0.5 m" */
export function formatWaveLimit(metres: number): string {
  return `${metres.toFixed(1)} m`;
}

/** "25 km/h" */
export function formatWindLimit(kmh: number): string {
  return `${Math.round(kmh)} km/h`;
}

/** What the card offers before alerts are on: the rule, stated as facts. */
export function alertOffCopy(spotName: string, thresholds: AlertThresholds): string {
  return (
    `Get a notification when the forecast for ${spotName} shows waves of at least ` +
    `${formatWaveLimit(thresholds.minWaveM)} and wind of at most ` +
    `${formatWindLimit(thresholds.maxWindKmh)}, in daylight, within the next day. ` +
    'Free, no account.'
  );
}

/** What the card says once alerts are on, naming the limits in use. */
export function alertOnCopy(spotName: string, thresholds: AlertThresholds): string {
  return (
    `Alerts are on for ${spotName}: waves of at least ${formatWaveLimit(thresholds.minWaveM)} ` +
    `and wind of at most ${formatWindLimit(thresholds.maxWindKmh)}, in daylight, within the ` +
    'next day. The forecast is checked every hour, with at most one notification a day.'
  );
}

export interface SubscribePayload {
  endpoint: string;
  p256dh: string;
  auth_key: string;
  spot_id: string;
  min_wave_m: number;
  max_wind_kmh: number;
}

/** VAPID application server key must be delivered as a BufferSource. */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalised = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normalised);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

/**
 * Convert `PushSubscription.toJSON()` output into the worker's subscribe
 * payload. Returns undefined when the browser gave us a malformed or
 * incomplete subscription (it happens — treat as untrusted input).
 */
export function buildSubscribePayload(
  subscriptionJson: unknown,
  spotId: string,
  thresholds: AlertThresholds = DEFAULT_ALERT_THRESHOLDS
): SubscribePayload | undefined {
  if (!isRecord(subscriptionJson)) return undefined;
  const { endpoint, keys } = subscriptionJson;
  if (typeof endpoint !== 'string' || endpoint.length === 0) return undefined;
  if (!isRecord(keys)) return undefined;
  const { p256dh, auth } = keys;
  if (typeof p256dh !== 'string' || typeof auth !== 'string') return undefined;
  return {
    endpoint,
    p256dh,
    auth_key: auth,
    spot_id: spotId,
    min_wave_m: thresholds.minWaveM,
    max_wind_kmh: thresholds.maxWindKmh,
  };
}

export type AlertSupport = 'supported' | 'ios-needs-install' | 'unsupported';

/**
 * Web push works everywhere modern except iOS Safari in the browser — there
 * it requires the PWA to be installed to the home screen first.
 */
export function detectAlertSupport(
  navigatorLike: { serviceWorker?: unknown; standalone?: unknown },
  windowLike: { PushManager?: unknown },
  userAgent: string
): AlertSupport {
  const hasApis = navigatorLike.serviceWorker !== undefined && windowLike.PushManager !== undefined;
  const isIos = /iPad|iPhone|iPod/.test(userAgent);
  if (hasApis) return 'supported';
  if (isIos && navigatorLike.standalone !== true) return 'ios-needs-install';
  return 'unsupported';
}

interface ServiceWorkerSource {
  serviceWorker?: {
    getRegistration(): Promise<
      { pushManager: { getSubscription(): Promise<{ endpoint: string } | null> } } | undefined
    >;
  };
}

/**
 * This device's existing push endpoint, or undefined. Uses getRegistration,
 * which settles at once: `serviceWorker.ready` never settles on a page that
 * has not registered a worker, such as /pro opened from a restore link.
 */
export async function existingPushEndpoint(
  source: ServiceWorkerSource
): Promise<string | undefined> {
  const registration = await source.serviceWorker?.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  return subscription?.endpoint;
}
