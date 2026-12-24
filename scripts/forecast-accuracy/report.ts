import type { ComparisonSlot, WaveComponent } from './comparison-site.ts';
import { combinedHeight, headlineComponent } from './comparison-site.ts';
import { finiteNumber, isRecord, list, text } from './json.ts';
import type { Pair, SummaryRow } from './score.ts';
import {
  forecastsFromSnapshot,
  LEAD_BUCKETS,
  observationsFromSnapshot,
  pairForecasts,
  parseUtc,
  summarise,
  VARIABLES,
  WAVE_MODELS,
} from './score.ts';

const APP_MODEL = 'marine_best_match';
const ALL_STATIONS = 'all buoys';

export interface SiteDifference {
  measure: string;
  unit: string;
  count: number;
  /** Mean of Tonnta minus the other site. */
  meanDifference: number;
  meanAbsoluteDifference: number;
}

function valueAt(response: unknown, field: string, time: number): number | undefined {
  if (!isRecord(response) || !isRecord(response.hourly)) return undefined;
  const index = list(response.hourly.time).findIndex((raw) => parseUtc(text(raw) ?? '') === time);
  return index < 0 ? undefined : finiteNumber(list(response.hourly[field])[index]);
}

function readComponent(value: unknown): WaveComponent | undefined {
  if (!isRecord(value)) return undefined;
  const heightM = finiteNumber(value.heightM);
  const periodS = finiteNumber(value.periodS);
  const from = text(value.from);
  if (heightM === undefined || periodS === undefined || from === undefined) return undefined;
  return {
    kind: value.kind === 'wind-wave' ? 'wind-wave' : 'swell',
    heightM,
    periodS,
    from,
    energyKj: finiteNumber(value.energyKj),
    sheltered: value.sheltered === true,
  };
}

function readSlot(value: unknown): ComparisonSlot | undefined {
  if (!isRecord(value)) return undefined;
  const time = text(value.time);
  if (time === undefined) return undefined;
  const components: WaveComponent[] = [];
  for (const entry of list(value.components)) {
    const component = readComponent(entry);
    if (component !== undefined) components.push(component);
  }
  return {
    time,
    components,
    windSpeedKmh: finiteNumber(value.windSpeedKmh),
    windFrom: text(value.windFrom),
  };
}

/**
 * How far Tonnta's numbers sit from the other site's, slot by slot, each
 * compared inside the snapshot that fetched both. This measures disagreement.
 */
export function siteDifferences(snapshots: readonly unknown[]): SiteDifference[] {
  const samples = new Map<string, { unit: string; values: number[] }>();
  function add(
    measure: string,
    unit: string,
    ours: number | undefined,
    theirs: number | undefined
  ) {
    if (ours === undefined || theirs === undefined) return;
    const entry = samples.get(measure) ?? { unit, values: [] };
    entry.values.push(ours - theirs);
    samples.set(measure, entry);
  }
  for (const snapshot of snapshots) {
    if (!isRecord(snapshot) || !isRecord(snapshot.comparison)) continue;
    const spot = text(snapshot.comparison.spot);
    const point = list(snapshot.points).find((entry) => isRecord(entry) && entry.id === spot);
    if (!isRecord(point)) continue;
    for (const raw of list(snapshot.comparison.slots)) {
      const slot = readSlot(raw);
      const time = slot === undefined ? undefined : parseUtc(slot.time);
      if (slot === undefined || time === undefined) continue;
      const height = valueAt(point.marine, `wave_height_${APP_MODEL}`, time);
      const period = valueAt(point.marine, `wave_period_${APP_MODEL}`, time);
      const headline = headlineComponent(slot.components);
      add(
        'Wave height against all their components combined',
        'm',
        height,
        combinedHeight(slot.components)
      );
      add('Wave height against their headline swell', 'm', height, headline?.heightM);
      add('Wave period against their headline swell', 's', period, headline?.periodS);
      add('Wind speed', 'km/h', valueAt(point.wind, 'wind_speed_10m', time), slot.windSpeedKmh);
    }
  }
  return [...samples.entries()].map(([measure, { unit, values }]) => ({
    measure,
    unit,
    count: values.length,
    meanDifference: values.reduce((sum, value) => sum + value, 0) / values.length,
    meanAbsoluteDifference: values.reduce((sum, value) => sum + Math.abs(value), 0) / values.length,
  }));
}

function signed(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}`;
}

function cell(row: SummaryRow | undefined): string {
  return row === undefined
    ? 'no data'
    : `${signed(row.bias)} / ${row.meanAbsoluteError.toFixed(2)} (${row.count})`;
}

function table(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');
}

function leadTable(
  rows: readonly SummaryRow[],
  firstColumn: string,
  keys: readonly string[],
  pick: (row: SummaryRow) => string
): string {
  const header = [firstColumn, ...LEAD_BUCKETS.map((lead) => `${lead} h`)];
  const body = keys
    .filter((key) => rows.some((row) => pick(row) === key))
    .map((key) => [
      key,
      ...LEAD_BUCKETS.map((lead) =>
        cell(rows.find((row) => pick(row) === key && row.lead === lead))
      ),
    ]);
  return body.length === 0 ? 'No paired values yet.' : table(header, body);
}

function parityLines(snapshots: readonly unknown[]): string[] {
  let checked = 0;
  let failed = 0;
  let unconfirmed = 0;
  for (const snapshot of snapshots) {
    if (!isRecord(snapshot) || !isRecord(snapshot.parity)) continue;
    checked += 1;
    if (list(snapshot.parity.differences).length > 0) failed += 1;
    if (list(snapshot.parity.unconfirmed).length > 0) unconfirmed += 1;
  }
  return [
    `Snapshots checked: ${checked}. Snapshots where the worker differed from Open-Meteo: ${failed}.`,
    `Snapshots where a difference could not be confirmed because the retry failed: ${unconfirmed}.`,
  ];
}

export function renderReport(snapshots: readonly unknown[]): string {
  const forecasts = snapshots.flatMap((snapshot) => forecastsFromSnapshot(snapshot));
  const observations = snapshots.flatMap((snapshot) => observationsFromSnapshot(snapshot));
  const pairs = pairForecasts(forecasts, observations);
  const pooled: Pair[] = pairs.map((pair) => ({ ...pair, station: ALL_STATIONS }));
  const byStation = summarise(pairs);
  const overall = summarise(pooled);
  const times = snapshots
    .map((snapshot) => (isRecord(snapshot) ? text(snapshot.retrievedAt) : undefined))
    .filter((value) => value !== undefined)
    .sort();
  const stations = [...new Set(pairs.map((pair) => pair.station))].sort();
  const models = [...WAVE_MODELS.map((model) => model.suffix), 'wind_best_match'];

  const lines: string[] = [
    '# Forecast accuracy',
    '',
    `Snapshots: ${snapshots.length}, from ${times[0] ?? 'none'} to ${times.at(-1) ?? 'none'}.`,
    `Snapshots without buoy readings: ${snapshots.filter((snapshot) => !isRecord(snapshot) || !isRecord(snapshot.buoys)).length}. A later snapshot fills the gap with a week of readings.`,
    `Forecast and buoy pairs: ${pairs.length}.`,
    '',
    'Each cell is bias / mean absolute error (sample count). Bias is forecast minus buoy: a negative bias means the forecast ran low.',
    'Lead time counts from when the forecast was fetched, not from the model run.',
    `Tonnta uses \`${APP_MODEL}\`. The other models are for comparison only.`,
    '',
  ];
  for (const variable of VARIABLES) {
    const pooledRows = overall.filter((row) => row.variable === variable.id);
    const stationRows = byStation.filter((row) => row.variable === variable.id);
    lines.push(
      `## ${variable.label} (${variable.unit})`,
      '',
      'All buoys, by model:',
      '',
      leadTable(pooledRows, 'Model', models, (row) => row.model),
      '',
      'Each buoy, by model:',
      '',
      leadTable(
        stationRows,
        'Buoy and model',
        stations.flatMap((station) => models.map((model) => `${station} ${model}`)),
        (row) => `${row.station} ${row.model}`
      ),
      ''
    );
  }

  const differences = siteDifferences(snapshots);
  lines.push(
    '## Tonnta against surf-forecast.com at Donabate',
    '',
    'This is disagreement between two forecasts, not accuracy. No instrument measures the beach.',
    'Their slots are 09:00, 15:00 and 21:00 local time. Whether a slot is an average or one instant is not stated on their page.',
    '',
    differences.length === 0
      ? 'No comparison slots yet.'
      : table(
          ['Measure', 'Mean of Tonnta minus theirs', 'Mean absolute difference', 'Slots'],
          differences.map((row) => [
            row.measure,
            `${signed(row.meanDifference)} ${row.unit}`,
            `${row.meanAbsoluteDifference.toFixed(2)} ${row.unit}`,
            String(row.count),
          ])
        ),
    '',
    '## Worker parity',
    '',
    ...parityLines(snapshots),
    '',
    '## Limits',
    '',
    '- The buoys are offshore. A good score here does not show the beach forecast is right.',
    '- The forecast wind is for 10 m above the sea. The height of the buoy wind sensor was not checked.',
    '- Buoy readings are used as published. The `QC_Flag` column is saved but not applied.',
    ''
  );
  return lines.join('\n');
}
