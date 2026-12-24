import { finiteNumber, isRecord, list, text } from './json.ts';
import { parseUtc } from './score.ts';

export interface ParityDifference {
  time: string;
  field: string;
  worker: number | undefined;
  source: number | undefined;
}

/** Worker field, the Open-Meteo field it must equal, and which response holds it. */
const FIELDS: readonly { worker: string; source: string; from: 'marine' | 'wind' }[] = [
  { worker: 'waveHeightM', source: 'wave_height', from: 'marine' },
  { worker: 'wavePeriodS', source: 'wave_period', from: 'marine' },
  { worker: 'waveDirectionDeg', source: 'wave_direction', from: 'marine' },
  { worker: 'seaTempC', source: 'sea_surface_temperature', from: 'marine' },
  { worker: 'windSpeedKmh', source: 'wind_speed_10m', from: 'wind' },
  { worker: 'windGustKmh', source: 'wind_gusts_10m', from: 'wind' },
  { worker: 'windDirectionDeg', source: 'wind_direction_10m', from: 'wind' },
];

const TOLERANCE = 0.005;

function indexByTime(response: unknown): Map<number, number> {
  const index = new Map<number, number>();
  if (!isRecord(response) || !isRecord(response.hourly)) return index;
  list(response.hourly.time).forEach((raw, position) => {
    const ms = parseUtc(text(raw) ?? '');
    if (ms !== undefined) index.set(ms, position);
  });
  return index;
}

function sourceValue(response: unknown, field: string, position: number): number | undefined {
  if (!isRecord(response) || !isRecord(response.hourly)) return undefined;
  return finiteNumber(list(response.hourly[field])[position]);
}

/**
 * Every hour and field where the worker's `/conditions` differs from the
 * Open-Meteo response the same request returns. An hour the worker left out is
 * not a difference: the worker omits hours with invalid inputs on purpose.
 */
export function compareConditions(
  worker: unknown,
  marine: unknown,
  wind: unknown
): ParityDifference[] {
  const differences: ParityDifference[] = [];
  if (!isRecord(worker)) return differences;
  const positions = { marine: indexByTime(marine), wind: indexByTime(wind) };
  const responses = { marine, wind };
  for (const hour of list(worker.hours)) {
    if (!isRecord(hour)) continue;
    const time = text(hour.time);
    const ms = time === undefined ? undefined : parseUtc(time);
    if (time === undefined || ms === undefined) continue;
    for (const field of FIELDS) {
      const position = positions[field.from].get(ms);
      const source =
        position === undefined
          ? undefined
          : sourceValue(responses[field.from], field.source, position);
      const workerValue = finiteNumber(hour[field.worker]);
      if (workerValue === undefined && source === undefined) continue;
      const same =
        workerValue !== undefined &&
        source !== undefined &&
        Math.abs(workerValue - source) <= TOLERANCE;
      if (!same) differences.push({ time, field: field.worker, worker: workerValue, source });
    }
  }
  return differences;
}
