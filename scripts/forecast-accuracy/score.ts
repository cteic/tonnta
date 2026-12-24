import { finiteNumber, isRecord, list, text } from './json.ts';

/** Lead times scored, in hours. A forecast counts toward the nearest one within six hours. */
export const LEAD_BUCKETS = [0, 24, 48, 72, 120] as const;
export type LeadBucket = (typeof LEAD_BUCKETS)[number];

const BUCKET_HALF_WIDTH_H = 6;
const HOUR_MS = 3_600_000;
const KNOTS_TO_KMH = 1.852;

/** Open-Meteo wave models requested, by the suffix Open-Meteo puts on each field. */
export const WAVE_MODELS: readonly { request: string; suffix: string }[] = [
  { request: 'best_match', suffix: 'marine_best_match' },
  { request: 'meteofrance_wave', suffix: 'meteofrance_wave' },
  { request: 'ecmwf_wam025', suffix: 'ecmwf_wam025' },
  { request: 'ncep_gfswave025', suffix: 'ncep_gfswave025' },
  { request: 'ewam', suffix: 'ewam' },
  { request: 'gwam', suffix: 'gwam' },
];

export interface VariableSpec {
  id: string;
  label: string;
  unit: string;
  /** Field in the Open-Meteo response, before any model suffix. */
  forecastField: string;
  source: 'marine' | 'wind';
  /** Column in the IWBNetwork table. */
  buoyColumn: string;
  buoyFactor: number;
  circular: boolean;
}

export const VARIABLES: readonly VariableSpec[] = [
  {
    id: 'height',
    label: 'Wave height',
    unit: 'm',
    forecastField: 'wave_height',
    source: 'marine',
    buoyColumn: 'WaveHeight',
    buoyFactor: 1,
    circular: false,
  },
  {
    id: 'period',
    label: 'Mean wave period',
    unit: 's',
    forecastField: 'wave_period',
    source: 'marine',
    buoyColumn: 'WavePeriod',
    buoyFactor: 1,
    circular: false,
  },
  {
    id: 'peak-period',
    label: 'Peak wave period',
    unit: 's',
    forecastField: 'wave_peak_period',
    source: 'marine',
    buoyColumn: 'Tp',
    buoyFactor: 1,
    circular: false,
  },
  {
    id: 'direction',
    label: 'Wave direction',
    unit: 'deg',
    forecastField: 'wave_direction',
    source: 'marine',
    buoyColumn: 'MeanWaveDirection',
    buoyFactor: 1,
    circular: true,
  },
  {
    id: 'wind-speed',
    label: 'Wind speed',
    unit: 'km/h',
    forecastField: 'wind_speed_10m',
    source: 'wind',
    buoyColumn: 'WindSpeed',
    buoyFactor: KNOTS_TO_KMH,
    circular: false,
  },
  {
    id: 'wind-direction',
    label: 'Wind direction',
    unit: 'deg',
    forecastField: 'wind_direction_10m',
    source: 'wind',
    buoyColumn: 'WindDirection',
    buoyFactor: 1,
    circular: true,
  },
];

export interface Observation {
  station: string;
  variable: string;
  /** Valid time, epoch milliseconds. */
  time: number;
  value: number;
}

export interface Forecast {
  station: string;
  variable: string;
  model: string;
  /** When the forecast was fetched, epoch milliseconds. Not the model run time. */
  retrievedAt: number;
  /** Valid time, epoch milliseconds. */
  time: number;
  value: number;
}

export interface Pair {
  station: string;
  variable: string;
  model: string;
  lead: LeadBucket;
  forecast: number;
  observed: number;
}

export interface SummaryRow {
  variable: string;
  station: string;
  model: string;
  lead: LeadBucket;
  count: number;
  /** Mean of forecast minus observed. Positive means the forecast ran high. */
  bias: number;
  meanAbsoluteError: number;
}

/** Signed smallest angle from `observed` to `forecast`, in degrees, within -180 to 180. */
export function circularDifference(forecast: number, observed: number): number {
  const raw = (((forecast - observed) % 360) + 360) % 360;
  return raw > 180 ? raw - 360 : raw;
}

/** The lead bucket a forecast belongs to, or undefined when it sits between buckets. */
export function leadBucket(leadHours: number): LeadBucket | undefined {
  if (leadHours < 0) return undefined;
  return LEAD_BUCKETS.find((bucket) =>
    bucket === 0
      ? leadHours < BUCKET_HALF_WIDTH_H
      : Math.abs(leadHours - bucket) <= BUCKET_HALF_WIDTH_H
  );
}

/** Open-Meteo returns UTC times with no zone suffix, such as `2026-12-24T14:00`. */
export function parseUtc(value: string): number | undefined {
  const withZone = /Z$|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`;
  const ms = Date.parse(withZone);
  return Number.isNaN(ms) ? undefined : ms;
}

function hourlySeries(response: unknown, field: string): { times: number[]; values: unknown[] } {
  if (!isRecord(response) || !isRecord(response.hourly)) return { times: [], values: [] };
  const times: number[] = [];
  for (const raw of list(response.hourly.time)) {
    const ms = parseUtc(text(raw) ?? '');
    if (ms === undefined) return { times: [], values: [] };
    times.push(ms);
  }
  return { times, values: [...list(response.hourly[field])] };
}

/** Every forecast value one snapshot holds for the buoy positions. */
export function forecastsFromSnapshot(snapshot: unknown): Forecast[] {
  if (!isRecord(snapshot)) return [];
  const retrievedAt = parseUtc(text(snapshot.retrievedAt) ?? '');
  if (retrievedAt === undefined) return [];
  const forecasts: Forecast[] = [];
  for (const point of list(snapshot.points)) {
    if (!isRecord(point) || point.kind !== 'buoy') continue;
    const station = text(point.id);
    if (station === undefined) continue;
    for (const variable of VARIABLES) {
      const models =
        variable.source === 'marine'
          ? WAVE_MODELS.map((model) => model.suffix)
          : ['wind_best_match'];
      for (const model of models) {
        const field =
          variable.source === 'marine'
            ? `${variable.forecastField}_${model}`
            : variable.forecastField;
        const { times, values } = hourlySeries(point[variable.source], field);
        times.forEach((time, index) => {
          const value = finiteNumber(values[index]);
          if (value === undefined) return;
          forecasts.push({ station, variable: variable.id, model, retrievedAt, time, value });
        });
      }
    }
  }
  return forecasts;
}

/** Buoy readings one snapshot holds. A missing reading stays missing: no row is made for it. */
export function observationsFromSnapshot(snapshot: unknown): Observation[] {
  if (!isRecord(snapshot) || !isRecord(snapshot.buoys) || !isRecord(snapshot.buoys.table)) {
    return [];
  }
  const table = snapshot.buoys.table;
  const columns = list(table.columnNames).map((name) => text(name) ?? '');
  const stationColumn = columns.indexOf('station_id');
  const timeColumn = columns.indexOf('time');
  if (stationColumn < 0 || timeColumn < 0) return [];
  const observations: Observation[] = [];
  for (const row of list(table.rows)) {
    const cells = list(row);
    const station = text(cells[stationColumn]);
    const time = parseUtc(text(cells[timeColumn]) ?? '');
    if (station === undefined || time === undefined) continue;
    for (const variable of VARIABLES) {
      const column = columns.indexOf(variable.buoyColumn);
      const value = column < 0 ? undefined : finiteNumber(cells[column]);
      if (value === undefined) continue;
      observations.push({
        station,
        variable: variable.id,
        time,
        value: value * variable.buoyFactor,
      });
    }
  }
  return observations;
}

/**
 * Pairs each forecast with the reading at the same station, variable and valid
 * time. Snapshots overlap, so a reading seen twice counts once.
 */
export function pairForecasts(
  forecasts: readonly Forecast[],
  observations: readonly Observation[]
): Pair[] {
  const observed = new Map<string, number>();
  for (const observation of observations) {
    observed.set(
      `${observation.station}|${observation.variable}|${observation.time}`,
      observation.value
    );
  }
  const pairs: Pair[] = [];
  for (const forecast of forecasts) {
    const value = observed.get(`${forecast.station}|${forecast.variable}|${forecast.time}`);
    if (value === undefined) continue;
    const lead = leadBucket((forecast.time - forecast.retrievedAt) / HOUR_MS);
    if (lead === undefined) continue;
    pairs.push({
      station: forecast.station,
      variable: forecast.variable,
      model: forecast.model,
      lead,
      forecast: forecast.value,
      observed: value,
    });
  }
  return pairs;
}

function isCircular(variableId: string): boolean {
  return VARIABLES.some((variable) => variable.id === variableId && variable.circular);
}

/** Bias and mean absolute error per variable, station, model and lead time. */
export function summarise(pairs: readonly Pair[]): SummaryRow[] {
  const groups = new Map<string, Pair[]>();
  for (const pair of pairs) {
    const key = `${pair.variable}|${pair.station}|${pair.model}|${pair.lead}`;
    const group = groups.get(key) ?? [];
    group.push(pair);
    groups.set(key, group);
  }
  const rows: SummaryRow[] = [];
  for (const group of groups.values()) {
    const first = group[0];
    if (first === undefined) continue;
    const circular = isCircular(first.variable);
    const errors = group.map((pair) =>
      circular ? circularDifference(pair.forecast, pair.observed) : pair.forecast - pair.observed
    );
    const count = errors.length;
    rows.push({
      variable: first.variable,
      station: first.station,
      model: first.model,
      lead: first.lead,
      count,
      bias: errors.reduce((sum, error) => sum + error, 0) / count,
      meanAbsoluteError: errors.reduce((sum, error) => sum + Math.abs(error), 0) / count,
    });
  }
  return rows.sort(
    (a, b) =>
      a.variable.localeCompare(b.variable) ||
      a.station.localeCompare(b.station) ||
      a.lead - b.lead ||
      a.model.localeCompare(b.model)
  );
}
