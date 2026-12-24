import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { parseComparisonForecast } from './comparison-site.ts';
import type { ParityDifference } from './parity.ts';
import { compareConditions } from './parity.ts';
import type { Point } from './points.ts';
import { allPoints } from './points.ts';
import {
  appMarineUrl,
  appWindUrl,
  buoyUrl,
  fetchJson,
  fetchText,
  studyMarineUrl,
  tideGaugeUrl,
  tidePredictionUrl,
} from './sources.ts';

/**
 * Saves one snapshot: what each source said at one moment. Later runs score
 * the forecasts in it against the buoy readings that arrive afterwards.
 *
 * Exit code 1 means the worker's `/conditions` differs from Open-Meteo.
 * The snapshot is written first either way.
 */

const WORKER_URL = process.env.WORKER_URL ?? 'https://tonnta-worker.pete-9c4.workers.dev';
const COMPARISON_URL = 'https://www.surf-forecast.com/breaks/Donabate/forecasts/latest/six_day';
const PARITY_SPOT = 'donabate';
/**
 * A week of readings in every snapshot. The Marine Institute server sometimes
 * refuses connections from a runner, and a later run then fills the gap.
 */
const BUOY_LOOKBACK_HOURS = 168;
const TIDE_LOOKBACK_HOURS = 24;
/** The worker caches for 15 minutes. A retry after that rules out a cache that predates a model update. */
const PARITY_RETRY_MS = 16 * 60_000;
const PAUSE_BETWEEN_POINTS_MS = 250;

const errors: string[] = [];

/** GitHub Actions reads `::warning::` and `::error::` commands from standard output. */
function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

async function attempt<T>(label: string, task: () => Promise<T>): Promise<T | null> {
  try {
    return await task();
  } catch (error) {
    errors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

interface ParityResult {
  attempts: number;
  /** Differences that count: found on the only attempt, or still there after the retry. */
  differences: ParityDifference[];
  /** Differences from a first attempt whose retry could not complete. Evidence, not a failure. */
  unconfirmed: ParityDifference[];
  worker: unknown;
  marine: unknown;
  wind: unknown;
}

async function parityOnce(
  point: Point
): Promise<Omit<ParityResult, 'attempts' | 'unconfirmed'> | null> {
  return attempt('parity', async () => {
    const [worker, marine, wind] = await Promise.all([
      fetchJson(`${WORKER_URL}/conditions?spot=${PARITY_SPOT}`),
      fetchJson(appMarineUrl(point)),
      fetchJson(appWindUrl(point)),
    ]);
    return { worker, marine, wind, differences: compareConditions(worker, marine, wind) };
  });
}

async function checkParity(point: Point, retry: boolean): Promise<ParityResult | null> {
  const first = await parityOnce(point);
  if (first === null) return null;
  if (first.differences.length === 0 || !retry) return { attempts: 1, unconfirmed: [], ...first };
  say(`Parity: ${first.differences.length} differences. Retrying after the cache expires.`);
  await sleep(PARITY_RETRY_MS);
  const second = await parityOnce(point);
  if (second === null) {
    errors.push(
      `parity: the retry failed, so ${first.differences.length} differences are unconfirmed`
    );
    return { attempts: 2, ...first, differences: [], unconfirmed: first.differences };
  }
  return { attempts: 2, unconfirmed: [], ...second };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      out: { type: 'string', default: 'out' },
      'no-parity-retry': { type: 'boolean', default: false },
    },
  });
  const retrievedAt = new Date().toISOString();
  const points = allPoints();

  const pointData = [];
  for (const point of points) {
    const marine = await attempt(`marine ${point.id}`, () => fetchJson(studyMarineUrl(point)));
    const wind = await attempt(`wind ${point.id}`, () => fetchJson(appWindUrl(point)));
    pointData.push({ ...point, marine, wind });
    await sleep(PAUSE_BETWEEN_POINTS_MS);
  }

  const buoys = await attempt('buoys', () => fetchJson(buoyUrl(BUOY_LOOKBACK_HOURS)));
  const tideGauge = await attempt('tide gauge', () =>
    fetchJson(tideGaugeUrl('Skerries Harbour', TIDE_LOOKBACK_HOURS))
  );
  const tidePrediction = await attempt('tide prediction', () =>
    fetchJson(tidePredictionUrl('Skerries', TIDE_LOOKBACK_HOURS))
  );
  const comparison = await attempt('comparison site', async () => {
    const forecast = parseComparisonForecast(await fetchText(COMPARISON_URL), 'Europe/Dublin');
    if (forecast.slots.length === 0) throw new Error('no forecast slots found in the page');
    return forecast;
  });

  const paritySpot = points.find((point) => point.id === PARITY_SPOT);
  const parity =
    paritySpot === undefined ? null : await checkParity(paritySpot, !values['no-parity-retry']);

  const snapshot = {
    schema: 1,
    retrievedAt,
    points: pointData,
    buoys,
    tide: { gauge: tideGauge, prediction: tidePrediction },
    comparison: comparison === null ? null : { spot: PARITY_SPOT, ...comparison },
    parity,
    errors,
  };

  mkdirSync(values.out, { recursive: true });
  const file = join(values.out, `snapshot-${retrievedAt.replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify(snapshot));
  say(`Wrote ${file}`);
  for (const error of errors) say(`::warning::${error}`);

  const differences = parity?.differences ?? [];
  if (differences.length > 0) {
    say(`::error::Worker /conditions differs from Open-Meteo in ${differences.length} values`);
    for (const difference of differences.slice(0, 20)) say(JSON.stringify(difference));
    process.exitCode = 1;
  }
  // Missing buoy readings are a warning: the next run that reaches the server brings a week of them.
  if (pointData.every((point) => point.marine === null)) {
    say('::error::No forecasts were saved');
    process.exitCode = 1;
  }
}

await main();
