import { getSpot, isRecord } from '@tonnta/data';
import type { HourlyConditions, TideEvent, WindState } from '@tonnta/types';

/**
 * Schema 1 history, as earlier builds wrote it, verdicts included. This build reads it
 * but never writes it, so an earlier build can still read and append to it.
 */
export const LEGACY_FORECAST_STORAGE_KEY = 'tonnta.forecast-snapshots.v1';
/** Schema 2 history: the only forecast key this build writes. */
export const FORECAST_STORAGE_KEY = 'tonnta.forecast-snapshots.v2';
const HOUR_MS = 3_600_000;
const MAX_SNAPSHOTS = 4096;
/** Keep well below common localStorage quotas, reserving space for beach reports. */
export const FORECAST_STORAGE_BUDGET_BYTES = 1024 * 1024;

export interface LocalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Tide turns either side of the saved hour, as the source gave them. */
export interface SnapshotTide {
  source: 'marine-institute';
  /** Heights are metres relative to OD Malin, unconverted. */
  datum: 'OD Malin';
  previous?: TideEvent;
  next?: TideEvent;
}

/**
 * A client-held copy of the raw hourly forecast values, not a verified upstream
 * model run. It records facts only: no verdict, reason or board.
 */
export interface ForecastSnapshot {
  schemaVersion: 2;
  id: string;
  spotId: string;
  targetHour: string;
  checkedAt: string;
  capturedAt: string;
  /** Source of the wave, wind and sea temperature values in `hour`. */
  source: 'open-meteo';
  configuration: {
    latitude: number;
    longitude: number;
    facing: number;
    timezone: string;
  };
  hour: HourlyConditions;
  /** Absent when no tide data was loaded, or for records saved before tides were kept. */
  tide?: SnapshotTide;
}

export type StorageResult<T> = { ok: true; value: T } | { ok: false; error: string };

const WIND_STATES: readonly WindState[] = [
  'offshore',
  'cross-off',
  'cross',
  'cross-on',
  'onshore',
  'glassy',
];

function isWindState(value: unknown): value is WindState {
  return typeof value === 'string' && WIND_STATES.some((state) => state === value);
}

function instant(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d\d-\d\dT.*Z$/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function finite(value: unknown, minimum: number, maximum: number): value is number {
  return (
    typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum
  );
}

/** A spot id is kept even when the spot has since been removed from the app. */
function storedSpotId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 100;
}

function parseTideEvent(value: unknown): TideEvent | undefined {
  if (
    !isRecord(value) ||
    !instant(value.time) ||
    (value.kind !== 'high' && value.kind !== 'low') ||
    !finite(value.heightM, -20, 20)
  )
    return undefined;
  return { time: value.time, kind: value.kind, heightM: value.heightM };
}

function parseTide(value: unknown): SnapshotTide | undefined {
  if (!isRecord(value) || value.source !== 'marine-institute' || value.datum !== 'OD Malin')
    return undefined;
  const tide: SnapshotTide = { source: 'marine-institute', datum: 'OD Malin' };
  if (value.previous !== undefined) {
    const previous = parseTideEvent(value.previous);
    if (previous === undefined) return undefined;
    tide.previous = previous;
  }
  if (value.next !== undefined) {
    const next = parseTideEvent(value.next);
    if (next === undefined) return undefined;
    tide.next = next;
  }
  if (tide.previous === undefined && tide.next === undefined) return undefined;
  return tide;
}

/**
 * Validate every stored field; local storage is untrusted and is never proof of issuance.
 *
 * Schema 1 records also held a verdict, reason, board, engine version and verdict
 * thresholds. They are read for their raw values only; those fields are ignored and
 * never returned, so an old saved forecast still loads without showing advice.
 */
export function parseForecastSnapshot(value: unknown): ForecastSnapshot | undefined {
  if (!isRecord(value) || !isRecord(value.hour) || !isRecord(value.configuration)) return undefined;
  const h = value.hour;
  const c = value.configuration;
  if (
    (value.schemaVersion !== 1 && value.schemaVersion !== 2) ||
    typeof value.id !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.id) ||
    !storedSpotId(value.spotId) ||
    !instant(value.targetHour) ||
    !instant(value.checkedAt) ||
    !instant(value.capturedAt) ||
    Date.parse(value.checkedAt) > Date.parse(value.capturedAt) ||
    value.source !== 'open-meteo' ||
    !finite(c.latitude, -90, 90) ||
    !finite(c.longitude, -180, 180) ||
    !finite(c.facing, 0, 360) ||
    typeof c.timezone !== 'string' ||
    c.timezone.length > 100 ||
    h.time !== value.targetHour ||
    Date.parse(value.targetHour) % HOUR_MS !== 0 ||
    !finite(h.waveHeightM, 0, 50) ||
    !finite(h.wavePeriodS, 0, 60) ||
    !finite(h.waveDirectionDeg, 0, 360) ||
    !finite(h.windSpeedKmh, 0, 500) ||
    !finite(h.windGustKmh, 0, 500) ||
    !finite(h.windDirectionDeg, 0, 360) ||
    !isWindState(h.windState) ||
    (h.seaTempC !== undefined && !finite(h.seaTempC, -10, 60)) ||
    (h.weatherCode !== undefined && !finite(h.weatherCode, 0, 99))
  )
    return undefined;
  const hour: HourlyConditions = {
    time: value.targetHour,
    waveHeightM: h.waveHeightM,
    wavePeriodS: h.wavePeriodS,
    waveDirectionDeg: h.waveDirectionDeg,
    windSpeedKmh: h.windSpeedKmh,
    windGustKmh: h.windGustKmh,
    windDirectionDeg: h.windDirectionDeg,
    windState: h.windState,
  };
  if (typeof h.seaTempC === 'number') hour.seaTempC = h.seaTempC;
  if (typeof h.weatherCode === 'number') hour.weatherCode = h.weatherCode;
  const snapshot: ForecastSnapshot = {
    schemaVersion: 2,
    id: value.id,
    spotId: value.spotId,
    targetHour: value.targetHour,
    checkedAt: value.checkedAt,
    capturedAt: value.capturedAt,
    source: 'open-meteo',
    configuration: {
      latitude: c.latitude,
      longitude: c.longitude,
      facing: c.facing,
      timezone: c.timezone,
    },
    hour,
  };
  if (value.schemaVersion === 2 && value.tide !== undefined) {
    const tide = parseTide(value.tide);
    if (tide === undefined) return undefined;
    snapshot.tide = tide;
  }
  return snapshot;
}

/**
 * The longest gap between an hour and a tide turn either side of it. Turns
 * come about every 6 h 12 min on this coast, so a turn further away than this
 * means the hour sits outside the loaded tide days.
 */
export const MAX_TIDE_TURN_GAP_MS = 8 * 60 * 60 * 1000;

/**
 * The tide turns either side of an hour, or undefined when no tide data covers
 * it. A turn more than MAX_TIDE_TURN_GAP_MS away is dropped, so an hour past
 * the loaded tide days is not saved with a stale turn.
 */
export function tideAround(
  tides: readonly TideEvent[] | undefined,
  targetHour: string
): SnapshotTide | undefined {
  const target = Date.parse(targetHour);
  const valid = (tides ?? [])
    .map(parseTideEvent)
    .filter((event): event is TideEvent => event !== undefined)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const near = (event: TideEvent | undefined): TideEvent | undefined =>
    event !== undefined && Math.abs(Date.parse(event.time) - target) <= MAX_TIDE_TURN_GAP_MS
      ? event
      : undefined;
  const previous = near(valid.filter((event) => Date.parse(event.time) <= target).at(-1));
  const next = near(valid.find((event) => Date.parse(event.time) > target));
  if (previous === undefined && next === undefined) return undefined;
  const tide: SnapshotTide = { source: 'marine-institute', datum: 'OD Malin' };
  if (previous !== undefined) tide.previous = previous;
  if (next !== undefined) tide.next = next;
  return tide;
}

export interface CaptureForecastInput {
  spotId: string;
  /** When the app checked its sources. This is NOT upstream issuance time. */
  checkedAt: number;
  capturedAt?: number;
  hours: HourlyConditions[];
  /** Tide predictions from the same check. Empty or absent means tide is unknown. */
  tides?: readonly TideEvent[] | undefined;
}

export async function captureForecastSnapshots(
  input: CaptureForecastInput
): Promise<ForecastSnapshot[]> {
  const spot = getSpot(input.spotId);
  if (spot === undefined) throw new Error('Unknown forecast spot');
  const configuration = {
    latitude: spot.latitude,
    longitude: spot.longitude,
    facing: spot.facing,
    timezone: spot.timezone,
  };
  const checkedAt = new Date(input.checkedAt).toISOString();
  const capturedAt = new Date(input.capturedAt ?? Date.now()).toISOString();
  return Promise.all(
    input.hours.map(async (hour) => {
      // Explicit ordering makes IDs stable across object construction and repeated renders.
      const canonicalHour: HourlyConditions = {
        time: new Date(hour.time).toISOString(),
        waveHeightM: hour.waveHeightM,
        wavePeriodS: hour.wavePeriodS,
        waveDirectionDeg: hour.waveDirectionDeg,
        windSpeedKmh: hour.windSpeedKmh,
        windGustKmh: hour.windGustKmh,
        windDirectionDeg: hour.windDirectionDeg,
        windState: hour.windState,
      };
      if (hour.seaTempC !== undefined) canonicalHour.seaTempC = hour.seaTempC;
      if (hour.weatherCode !== undefined) canonicalHour.weatherCode = hour.weatherCode;
      const tide = tideAround(input.tides, canonicalHour.time);
      // The identity covers the forecast content only. Check and save times stay out of
      // it, so the same values seen on a later check dedupe to the first saved record.
      const content = {
        schemaVersion: 2 as const,
        spotId: input.spotId,
        targetHour: canonicalHour.time,
        source: 'open-meteo' as const,
        configuration,
        hour: canonicalHour,
        ...(tide === undefined ? {} : { tide }),
      };
      const hash = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(JSON.stringify(content))
      );
      const id = [...new Uint8Array(hash)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
      const snapshot = parseForecastSnapshot({ ...content, id, checkedAt, capturedAt });
      if (snapshot === undefined) throw new Error('Invalid forecast snapshot');
      return snapshot;
    })
  );
}

function readSnapshotKey(
  storage: LocalStorageLike,
  key: string
): StorageResult<ForecastSnapshot[]> {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return { ok: true, value: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed))
      return { ok: false, error: 'Saved forecast history could not be read.' };
    const snapshots = parsed.map(parseForecastSnapshot);
    if (snapshots.some((snapshot) => snapshot === undefined))
      return {
        ok: false,
        error: 'Saved forecast history is damaged. Existing data has not been changed.',
      };
    return {
      ok: true,
      value: snapshots.filter((snapshot): snapshot is ForecastSnapshot => snapshot !== undefined),
    };
  } catch {
    return { ok: false, error: 'Saved forecast history is unavailable on this device.' };
  }
}

/**
 * Both histories, newest first. Schema 1 records come back with raw values only; their
 * stored verdicts stay in the schema 1 key untouched and are never returned. A damaged
 * schema 1 key is left as it is and skipped, so it cannot hide forecasts this build
 * saved: capture and comparison stay in step.
 */
export function readForecastSnapshots(
  storage: LocalStorageLike
): StorageResult<ForecastSnapshot[]> {
  const current = readSnapshotKey(storage, FORECAST_STORAGE_KEY);
  if (!current.ok) return current;
  const legacy = readSnapshotKey(storage, LEGACY_FORECAST_STORAGE_KEY);
  const byId = new Map(current.value.map((snapshot) => [snapshot.id, snapshot]));
  for (const snapshot of legacy.ok ? legacy.value : [])
    if (!byId.has(snapshot.id)) byId.set(snapshot.id, snapshot);
  return {
    ok: true,
    value: [...byId.values()].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)),
  };
}

export function persistForecastSnapshots(
  storage: LocalStorageLike,
  snapshots: ForecastSnapshot[]
): StorageResult<null> {
  // Only the schema 2 key is rewritten. The schema 1 key is left byte for byte as it was.
  const previous = readSnapshotKey(storage, FORECAST_STORAGE_KEY);
  if (!previous.ok) return previous;
  const byId = new Map(previous.value.map((snapshot) => [snapshot.id, snapshot]));
  for (const value of snapshots) {
    const snapshot = parseForecastSnapshot(value);
    if (snapshot === undefined) return { ok: false, error: 'Invalid forecast snapshot.' };
    // First saved evidence is immutable. A later render must not replace it.
    if (!byId.has(snapshot.id)) byId.set(snapshot.id, snapshot);
  }
  const retained = [...byId.values()]
    .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))
    .slice(0, MAX_SNAPSHOTS);
  const encoded = retained.map((snapshot) => JSON.stringify(snapshot));
  // localStorage commonly counts UTF-16 code units; use a conservative byte estimate.
  let characters = 2 + encoded.reduce((total, item) => total + item.length + 1, 0);
  while (characters * 2 > FORECAST_STORAGE_BUDGET_BYTES && encoded.length > 0) {
    const removed = encoded.pop();
    characters -= (removed?.length ?? 0) + 1;
  }
  for (;;) {
    try {
      storage.setItem(FORECAST_STORAGE_KEY, `[${encoded.join(',')}]`);
      return { ok: true, value: null };
    } catch (error) {
      const quota =
        isRecord(error) &&
        (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');
      // Retry only a known quota failure. A denied/unavailable store must not be retried.
      if (!quota || encoded.length <= 1) {
        return { ok: false, error: 'Forecast history could not be saved on this device.' };
      }
      // Bounded geometric eviction preserves newer evidence and never touches reports.
      encoded.splice(Math.max(1, Math.floor(encoded.length / 2)));
    }
  }
}

export function matchForecastSnapshot(
  snapshots: ForecastSnapshot[],
  spotId: string,
  observedAt: string
): ForecastSnapshot | undefined {
  const visit = Date.parse(observedAt);
  if (!Number.isFinite(visit)) return undefined;
  return snapshots
    .filter(
      (snapshot) =>
        snapshot.spotId === spotId &&
        Date.parse(snapshot.targetHour) <= visit &&
        Date.parse(snapshot.targetHour) + HOUR_MS > visit &&
        Date.parse(snapshot.capturedAt) <= visit &&
        Date.parse(snapshot.checkedAt) <= visit
    )
    .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt) || a.id.localeCompare(b.id))[0];
}
