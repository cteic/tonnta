import type { HourlyConditions, Spot, SwellComponent, WindState } from '@tonnta/types';

import { isForecastFresh } from '../freshness';
import { asFiniteNumber, hasValidSurfInputs, isRecord } from '../guards';
import { readSwellComponent } from '../swell-component';

/**
 * The worker's `GET /forecast?spot=<id>` answer: the spot's Open-Meteo hours,
 * fetched and cached at the edge so a phone makes one fast request instead of
 * two to Open-Meteo.
 */
export interface ForecastPayload {
  spotId: string;
  /** When the worker fetched these hours from Open-Meteo. */
  generatedAt: string;
  hours: HourlyConditions[];
}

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

/** A real UTC time such as "2026-12-09T12:00:00Z", as the Open-Meteo reader writes it. */
function isUtcTime(value: unknown): value is string {
  if (typeof value !== 'string' || !value.endsWith('Z')) return false;
  const timeMs = Date.parse(value);
  return (
    Number.isFinite(timeMs) && new Date(timeMs).toISOString().slice(0, 16) === value.slice(0, 16)
  );
}

function parseSwell(value: unknown): SwellComponent | undefined {
  if (!isRecord(value)) return undefined;
  return readSwellComponent(value.heightM, value.periodS, value.directionDeg);
}

/** One hour from the payload, or undefined when its time or a required number is not valid. */
export function parseHourlyConditions(value: unknown): HourlyConditions | undefined {
  if (!isRecord(value) || !isUtcTime(value.time) || !isWindState(value.windState)) {
    return undefined;
  }
  const waveHeightM = asFiniteNumber(value.waveHeightM);
  const wavePeriodS = asFiniteNumber(value.wavePeriodS);
  const waveDirectionDeg = asFiniteNumber(value.waveDirectionDeg);
  const windSpeedKmh = asFiniteNumber(value.windSpeedKmh);
  const windGustKmh = asFiniteNumber(value.windGustKmh);
  const windDirectionDeg = asFiniteNumber(value.windDirectionDeg);
  if (
    waveHeightM === undefined ||
    wavePeriodS === undefined ||
    waveDirectionDeg === undefined ||
    windSpeedKmh === undefined ||
    windGustKmh === undefined ||
    windDirectionDeg === undefined
  ) {
    return undefined;
  }
  const hour: HourlyConditions = {
    time: value.time,
    waveHeightM,
    wavePeriodS,
    waveDirectionDeg,
    windSpeedKmh,
    windGustKmh,
    windDirectionDeg,
    windState: value.windState,
  };
  if (!hasValidSurfInputs(hour)) return undefined;
  const seaTempC = asFiniteNumber(value.seaTempC);
  const weatherCode = asFiniteNumber(value.weatherCode);
  if (seaTempC !== undefined) hour.seaTempC = seaTempC;
  if (weatherCode !== undefined) hour.weatherCode = weatherCode;
  const primarySwell = parseSwell(value.primarySwell);
  const secondarySwell = parseSwell(value.secondarySwell);
  if (primarySwell !== undefined) hour.primarySwell = primarySwell;
  if (secondarySwell !== undefined) hour.secondarySwell = secondarySwell;
  const windWaves = parseSwell(value.windWaves);
  if (windWaves !== undefined) hour.windWaves = windWaves;
  return hour;
}

/**
 * The payload for `spotId`, keeping only well-formed hours. Undefined when it
 * is for another spot, has no usable hours, or is not a payload at all.
 */
export function parseForecastPayload(value: unknown, spotId: string): ForecastPayload | undefined {
  if (!isRecord(value) || value.spotId !== spotId || !isUtcTime(value.generatedAt)) {
    return undefined;
  }
  if (!Array.isArray(value.hours)) return undefined;
  const hours = value.hours
    .map(parseHourlyConditions)
    .filter((hour): hour is HourlyConditions => hour !== undefined);
  if (hours.length === 0) return undefined;
  return { spotId, generatedAt: value.generatedAt, hours };
}

/** How long a phone waits for the worker before falling back to Open-Meteo itself. */
export const FORECAST_PROXY_TIMEOUT_MS = 10_000;

/** A phone's clock can run a little behind the worker's. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

/**
 * When the worker read the payload's hours from Open-Meteo, never later than
 * `now`. Undefined when that is too long ago, or too far ahead, to call the
 * hours current.
 */
export function forecastReadAt(payload: ForecastPayload, now: number): number | undefined {
  const generatedAt = Date.parse(payload.generatedAt);
  if (generatedAt - now > CLOCK_SKEW_MS) return undefined;
  const readAt = Math.min(generatedAt, now);
  return isForecastFresh(readAt, now) ? readAt : undefined;
}

export interface WorkerForecast {
  hours: HourlyConditions[];
  /** When the worker read these hours from Open-Meteo, not when the phone asked. */
  readAt: number;
}

/**
 * The spot's forecast hours from the worker. Throws on a timeout, an HTTP
 * error, a payload that does not parse or one read too long ago, so the caller
 * can fall back.
 */
export async function fetchForecastFromWorker(
  spot: Spot,
  forecastUrl: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = FORECAST_PROXY_TIMEOUT_MS,
  now: number = Date.now()
): Promise<WorkerForecast> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  try {
    const response = await fetchImpl(`${forecastUrl}?spot=${encodeURIComponent(spot.id)}`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Forecast proxy: HTTP ${response.status}`);
    const payload = parseForecastPayload(await response.json(), spot.id);
    if (payload === undefined) throw new Error('Forecast proxy: malformed payload');
    const readAt = forecastReadAt(payload, now);
    if (readAt === undefined) throw new Error('Forecast proxy: stale payload');
    return { hours: payload.hours, readAt };
  } finally {
    clearTimeout(timer);
  }
}
