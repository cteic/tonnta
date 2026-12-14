import type { HourlyConditions, Spot, WindState } from '@tonnta/types';

import { isDaylightHour } from './daylight';
import { isRecord } from './guards';

/**
 * Schema version 3 of the hourly conditions timeline the worker serves and the
 * home-screen widget reads. Facts only: wave, wind and sea temperature for
 * each hour, whether the hour is wholly in daylight, and when it expires.
 * There is no verdict, reason, board or window in it, and the guard rejects a
 * payload that carries one.
 */

export const CONDITIONS_SCHEMA_VERSION = 3;

/** How many hours from the current one the timeline covers. */
export const CONDITIONS_TIMELINE_HOURS = 24;

const HOUR_MS = 60 * 60 * 1000;

export interface HourConditions {
  time: string;
  /** Exclusive end of the hour, ISO. */
  validUntil: string;
  /** True only when the whole hour is between sunrise and sunset. */
  daylight: boolean;
  waveHeightM: number;
  wavePeriodS: number;
  waveDirectionDeg: number;
  windSpeedKmh: number;
  windGustKmh: number;
  windDirectionDeg: number;
  windState: WindState;
  seaTempC?: number;
}

export interface ConditionsTimeline {
  schemaVersion: typeof CONDITIONS_SCHEMA_VERSION;
  spot: { id: string; name: string; irishName?: string };
  generatedAt: string;
  hours: HourConditions[];
}

/** Advice fields from schema version 2. A v3 payload carrying any of them is rejected. */
const ADVICE_FIELDS: readonly string[] = [
  'verdict',
  'verdictLabel',
  'reason',
  'board',
  'swimVerdict',
  'swimReason',
  'swimRecommendationWithheld',
  'nextGoodWindow',
];

const WIND_STATES: readonly WindState[] = [
  'offshore',
  'cross-off',
  'cross',
  'cross-on',
  'onshore',
  'glassy',
];

function isWindState(value: unknown): value is WindState {
  return WIND_STATES.some((state) => state === value);
}

function isTime(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function nonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function bearing(value: unknown): value is number {
  return nonNegative(value) && value <= 360;
}

function hasAdvice(value: Record<string, unknown>): boolean {
  return ADVICE_FIELDS.some((field) => field in value);
}

export function toHourConditions(hour: HourlyConditions, spot: Spot): HourConditions {
  const entry: HourConditions = {
    time: hour.time,
    validUntil: new Date(Date.parse(hour.time) + HOUR_MS).toISOString(),
    daylight: isDaylightHour(hour.time, spot),
    waveHeightM: hour.waveHeightM,
    wavePeriodS: hour.wavePeriodS,
    waveDirectionDeg: hour.waveDirectionDeg,
    windSpeedKmh: hour.windSpeedKmh,
    windGustKmh: hour.windGustKmh,
    windDirectionDeg: hour.windDirectionDeg,
    windState: hour.windState,
  };
  if (hour.seaTempC !== undefined && Number.isFinite(hour.seaTempC)) {
    entry.seaTempC = hour.seaTempC;
  }
  return entry;
}

export function isHourConditions(value: unknown): value is HourConditions {
  if (!isRecord(value) || hasAdvice(value) || !isTime(value.time)) return false;
  return (
    isTime(value.validUntil) &&
    Date.parse(value.validUntil) === Date.parse(value.time) + HOUR_MS &&
    typeof value.daylight === 'boolean' &&
    nonNegative(value.waveHeightM) &&
    nonNegative(value.wavePeriodS) &&
    bearing(value.waveDirectionDeg) &&
    nonNegative(value.windSpeedKmh) &&
    nonNegative(value.windGustKmh) &&
    bearing(value.windDirectionDeg) &&
    isWindState(value.windState) &&
    (value.seaTempC === undefined ||
      (typeof value.seaTempC === 'number' && Number.isFinite(value.seaTempC)))
  );
}

export function isConditionsTimeline(value: unknown): value is ConditionsTimeline {
  if (
    !isRecord(value) ||
    hasAdvice(value) ||
    value.schemaVersion !== CONDITIONS_SCHEMA_VERSION ||
    !isRecord(value.spot) ||
    typeof value.spot.id !== 'string' ||
    typeof value.spot.name !== 'string' ||
    (value.spot.irishName !== undefined && typeof value.spot.irishName !== 'string') ||
    !isTime(value.generatedAt)
  )
    return false;
  const hours: unknown = value.hours;
  if (!Array.isArray(hours) || !hours.every(isHourConditions)) return false;
  return hours.every((hour, index) => {
    const previous = hours[index - 1];
    return previous === undefined || Date.parse(hour.time) > Date.parse(previous.time);
  });
}

/** From the hour containing `now`, `count` hours forward; empty when no hour covers `now`. */
export function buildConditionsTimeline(
  hours: HourlyConditions[],
  spot: Spot,
  now: number,
  count: number = CONDITIONS_TIMELINE_HOURS
): ConditionsTimeline {
  const ordered = hours
    .filter((hour) => Number.isFinite(Date.parse(hour.time)))
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
    .filter(
      (hour, index, sorted) =>
        index === 0 || Date.parse(hour.time) !== Date.parse(sorted[index - 1]?.time ?? '')
    );
  const current = ordered.some(
    (hour) => Date.parse(hour.time) <= now && Date.parse(hour.time) + HOUR_MS > now
  );
  const upcoming = (current ? ordered : [])
    .filter((hour) => Date.parse(hour.time) + HOUR_MS > now)
    .slice(0, count)
    .map((hour) => toHourConditions(hour, spot));
  const summary: ConditionsTimeline['spot'] = { id: spot.id, name: spot.name };
  if (spot.irishName !== undefined) {
    summary.irishName = spot.irishName;
  }
  return {
    schemaVersion: CONDITIONS_SCHEMA_VERSION,
    spot: summary,
    generatedAt: new Date(now).toISOString(),
    hours: upcoming,
  };
}
