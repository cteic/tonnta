import type { HourlyConditions, Spot, SwellComponent } from '@tonnta/types';

import {
  asFiniteNumber,
  hasValidSurfInputs,
  isNullableNumberArray,
  isRecord,
  isStringArray,
} from '../guards';
import { classifyWind } from '../verdict';

/**
 * Open-Meteo regional modeled sea conditions merged with hourly modeled wind.
 * No model is selected explicitly: the API uses its Best Match default. These
 * aggregate wave variables are not local breaking-wave or swell measurements.
 * Returned grid-cell coordinates and model issuance are not retained here yet;
 * a caller's retrieval timestamp must not be described as model issuance time.
 * The keyless public endpoints are for non-commercial use. Web caches requests;
 * native clients currently fetch directly rather than through a shared proxy.
 */

const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

interface HourlySeries {
  time: string[];
  series: Map<string, (number | null)[]>;
}

function parseHourly(payload: unknown, keys: string[]): HourlySeries {
  if (!isRecord(payload) || !isRecord(payload.hourly)) {
    throw new Error('Open-Meteo: unexpected response shape');
  }
  const hourly = payload.hourly;
  if (!isStringArray(hourly.time)) {
    throw new Error('Open-Meteo: missing hourly.time');
  }
  // Open-Meteo returns null for an hour it has no value for, for example sea
  // temperature at a coastal grid cell. Keep the nulls; each hour decides.
  const series = new Map<string, (number | null)[]>();
  for (const key of keys) {
    const values = hourly[key];
    if (!isNullableNumberArray(values) || values.length !== hourly.time.length) {
      throw new Error(`Open-Meteo: missing or malformed hourly.${key}`);
    }
    series.set(key, values);
  }
  return { time: hourly.time, series };
}

/** A series the verdict can do without: missing or malformed gives undefined, not an error. */
function optionalSeries(payload: unknown, key: string): (number | null)[] | undefined {
  if (!isRecord(payload) || !isRecord(payload.hourly)) return undefined;
  const values = payload.hourly[key];
  return isNullableNumberArray(values) ? values : undefined;
}

function seriesValue(data: HourlySeries, key: string, index: number): number | undefined {
  return asFiniteNumber(data.series.get(key)?.[index]);
}

const AGGREGATE_FIELDS = [
  'wave_height',
  'wave_period',
  'wave_direction',
  'sea_surface_temperature',
];

function swellKeys(prefix: string): string[] {
  return ['height', 'period', 'direction'].map((field) => `${prefix}_wave_${field}`);
}

function swellReader(payload: unknown, prefix: string, count: number) {
  const hourly = isRecord(payload) && isRecord(payload.hourly) ? payload.hourly : {};
  const [height, period, direction] = swellKeys(prefix).map((key): readonly unknown[] => {
    const values: unknown = hourly[key];
    return Array.isArray(values) && values.length === count ? values : [];
  });
  return (index: number): SwellComponent | undefined => {
    const heightM = asFiniteNumber(height?.[index]);
    const periodS = asFiniteNumber(period?.[index]);
    const directionDeg = asFiniteNumber(direction?.[index]);
    const part: SwellComponent = {};
    if (heightM !== undefined && heightM >= 0) part.heightM = heightM;
    // With zero waves there is no swell period or direction to present.
    if (heightM !== 0) {
      if (periodS !== undefined && periodS > 0) part.periodS = periodS;
      if (directionDeg !== undefined && directionDeg >= 0 && directionDeg <= 360)
        part.directionDeg = directionDeg;
    }
    return Object.keys(part).length > 0 ? part : undefined;
  };
}

export async function fetchHourlyConditions(
  spot: Spot,
  fetchImpl: typeof fetch = fetch,
  { includeSwells = false }: { includeSwells?: boolean } = {}
): Promise<HourlyConditions[]> {
  const marineParams = new URLSearchParams({
    latitude: String(spot.latitude),
    longitude: String(spot.longitude),
    hourly: AGGREGATE_FIELDS.join(','),
    timezone: 'UTC',
    forecast_days: '7',
  });
  const windParams = new URLSearchParams({
    latitude: String(spot.latitude),
    longitude: String(spot.longitude),
    hourly: 'wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code',
    wind_speed_unit: 'kmh',
    timezone: 'UTC',
    forecast_days: '7',
  });

  async function fetchMarine(): Promise<Response> {
    if (includeSwells) {
      const extendedParams = new URLSearchParams(marineParams);
      extendedParams.set(
        'hourly',
        [...AGGREGATE_FIELDS, ...swellKeys('swell'), ...swellKeys('secondary_swell')].join(',')
      );
      const result = await fetchImpl(`${MARINE_URL}?${extendedParams}`);
      // Some endpoint/model combinations may reject the optional parameters.
      // Keep aggregate forecasts available without masking an outage or rate limit.
      if (result.status !== 400) return result;
    }
    return fetchImpl(`${MARINE_URL}?${marineParams}`);
  }
  const [marineRes, windRes] = await Promise.all([
    fetchMarine(),
    fetchImpl(`${FORECAST_URL}?${windParams}`),
  ]);
  if (!marineRes.ok) {
    throw new Error(`Open-Meteo marine: HTTP ${marineRes.status}`);
  }
  if (!windRes.ok) {
    throw new Error(`Open-Meteo forecast: HTTP ${windRes.status}`);
  }

  const marinePayload: unknown = await marineRes.json();
  const marine = parseHourly(marinePayload, AGGREGATE_FIELDS);
  const primarySwell = swellReader(marinePayload, 'swell', marine.time.length);
  const secondarySwell = swellReader(marinePayload, 'secondary_swell', marine.time.length);
  const windPayload: unknown = await windRes.json();
  const wind = parseHourly(windPayload, ['wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m']);
  const weatherCodes = optionalSeries(windPayload, 'weather_code');

  const windIndexByTime = new Map(wind.time.map((time, index) => [time, index]));

  const hours: HourlyConditions[] = [];
  for (let i = 0; i < marine.time.length; i += 1) {
    const time = marine.time[i];
    if (time === undefined || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time)) continue;
    const windIndex = windIndexByTime.get(time);
    if (windIndex === undefined) continue;

    const waveHeightM = seriesValue(marine, 'wave_height', i);
    const wavePeriodS = seriesValue(marine, 'wave_period', i);
    const waveDirectionDeg = seriesValue(marine, 'wave_direction', i);
    const windSpeedKmh = seriesValue(wind, 'wind_speed_10m', windIndex);
    const windDirectionDeg = seriesValue(wind, 'wind_direction_10m', windIndex);
    const windGustKmh = seriesValue(wind, 'wind_gusts_10m', windIndex);
    // An hour without waves or wind cannot be judged, so it is left out
    // rather than failing the whole forecast.
    if (
      waveHeightM === undefined ||
      wavePeriodS === undefined ||
      waveDirectionDeg === undefined ||
      windSpeedKmh === undefined ||
      windDirectionDeg === undefined ||
      windGustKmh === undefined
    ) {
      continue;
    }
    const hour: HourlyConditions = {
      // Open-Meteo emits "2026-07-03T11:00" with timezone=UTC; normalise to full ISO
      time: `${time}:00Z`,
      waveHeightM,
      wavePeriodS,
      waveDirectionDeg,
      windSpeedKmh,
      windGustKmh,
      windDirectionDeg,
      windState: classifyWind(windDirectionDeg, windSpeedKmh, spot),
    };
    const timeMs = Date.parse(hour.time);
    if (
      !hasValidSurfInputs(hour) ||
      !Number.isFinite(timeMs) ||
      new Date(timeMs).toISOString().slice(0, 16) !== time
    )
      continue;
    const seaTempC = seriesValue(marine, 'sea_surface_temperature', i);
    if (seaTempC !== undefined) hour.seaTempC = seaTempC;
    const weatherCode = weatherCodes?.[windIndex];
    if (typeof weatherCode === 'number' && Number.isFinite(weatherCode)) {
      hour.weatherCode = weatherCode;
    }
    if (includeSwells) {
      const primary = primarySwell(i);
      if (primary !== undefined) hour.primarySwell = primary;
      const secondary = secondarySwell(i);
      if (secondary !== undefined) hour.secondarySwell = secondary;
    }
    hours.push(hour);
  }
  return hours;
}
