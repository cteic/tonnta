import { finiteNumber, isRecord, list, text } from './json.ts';

/**
 * Reads the public six-day forecast table from surf-forecast.com for one break.
 * It is a second forecast, not a measurement: a gap between it and Tonnta
 * shows the two disagree, never which one is right.
 */

export interface WaveComponent {
  /** `swell` for the three swell rows, `wind-wave` for the wind-wave row. */
  kind: 'swell' | 'wind-wave';
  heightM: number;
  periodS: number;
  /** Compass letters the waves come from, as the page prints them. */
  from: string;
  energyKj: number | undefined;
  /** The page marks a component the break is sheltered from with a negative height. */
  sheltered: boolean;
}

export interface ComparisonSlot {
  /** Slot time in UTC. The page gives a local date and an hour of 9, 15 or 21. */
  time: string;
  components: WaveComponent[];
  windSpeedKmh: number | undefined;
  windFrom: string | undefined;
}

export interface ComparisonForecast {
  issued: string | undefined;
  slots: ComparisonSlot[];
}

const ENTITIES: Readonly<Record<string, string>> = {
  '&quot;': '"',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&#39;': "'",
  '&thinsp;': ' ',
};

function decodeEntities(value: string): string {
  return value.replace(/&(?:quot|amp|lt|gt|#39|thinsp);/g, (entity) => ENTITIES[entity] ?? entity);
}

function rowCells(html: string, row: string): string[] {
  const start = html.indexOf(`data-row="${row}"`);
  if (start < 0) return [];
  const end = html.indexOf('</tr>', start);
  const body = html.slice(start, end < 0 ? undefined : end);
  return body.match(/<td[\s\S]*?<\/td>/g) ?? [];
}

/** Offset of a time zone from UTC at one instant, in minutes. */
function zoneOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(instant);
  const part = (type: string): number =>
    Number(parts.find((entry) => entry.type === type)?.value ?? Number.NaN);
  const asUtc = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute')
  );
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** UTC time of a local calendar date and hour in a time zone. */
export function localHourToUtc(date: string, hour: number, timeZone: string): string | undefined {
  const guess = Date.parse(`${date}T${String(hour).padStart(2, '0')}:00:00Z`);
  if (Number.isNaN(guess)) return undefined;
  const offset = zoneOffsetMinutes(new Date(guess), timeZone);
  return new Date(guess - offset * 60_000).toISOString();
}

function parseComponents(cell: string): WaveComponent[] {
  const attribute = /data-swell-tooltip="([^"]*)"/.exec(cell)?.[1];
  if (attribute === undefined) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeEntities(attribute));
  } catch {
    return [];
  }
  if (!isRecord(parsed)) return [];
  const components: WaveComponent[] = [];
  list(parsed.swells).forEach((entry, index) => {
    if (!isRecord(entry)) return;
    const height = finiteNumber(entry.height);
    const period = finiteNumber(entry.period);
    const from = text(entry.letters);
    if (height === undefined || period === undefined || from === undefined) return;
    components.push({
      // The page lists three swells, then wind waves in the fourth place.
      kind: index === 3 ? 'wind-wave' : 'swell',
      heightM: Math.abs(height),
      periodS: period,
      from,
      energyKj: finiteNumber(entry.energy),
      sheltered: height < 0,
    });
  });
  return components;
}

export function parseComparisonForecast(html: string, timeZone: string): ComparisonForecast {
  const issuedMatch = /Issued:\s*<b>([^<]*)<\/b>/.exec(html)?.[1];
  const issued = issuedMatch === undefined ? undefined : decodeEntities(issuedMatch).trim();

  const dates: string[] = [];
  for (const cell of rowCells(html, 'days')) {
    const date = /data-date="(\d{4}-\d{2}-\d{2})"/.exec(cell)?.[1];
    const span = Number(/colspan="(\d+)"/.exec(cell)?.[1] ?? '1');
    if (date === undefined) continue;
    for (let i = 0; i < span; i += 1) dates.push(date);
  }
  const hours = rowCells(html, 'time').map((cell) =>
    Number(/data-hour="(\d+)"/.exec(cell)?.[1] ?? Number.NaN)
  );
  const waves = rowCells(html, 'wave-graph');
  const winds = rowCells(html, 'wind');

  const slots: ComparisonSlot[] = [];
  hours.forEach((hour, index) => {
    const date = dates[index];
    if (date === undefined || Number.isNaN(hour)) return;
    const time = localHourToUtc(date, hour, timeZone);
    if (time === undefined) return;
    const windCell = winds[index] ?? '';
    const speed = /data-speed="([\d.]+)"/.exec(windCell)?.[1];
    slots.push({
      time,
      components: parseComponents(waves[index] ?? ''),
      windSpeedKmh: speed === undefined ? undefined : finiteNumber(Number(speed)),
      windFrom: /wind-icon__letters">([A-Z]+)</.exec(windCell)?.[1],
    });
  });
  return { issued, slots };
}

/** Height of several wave trains added by energy: the root of the summed squares. */
export function combinedHeight(components: readonly WaveComponent[]): number | undefined {
  if (components.length === 0) return undefined;
  return Math.sqrt(components.reduce((sum, part) => sum + part.heightM ** 2, 0));
}

/** The component with the most energy, which the page shows as the headline swell. */
export function headlineComponent(components: readonly WaveComponent[]): WaveComponent | undefined {
  return [...components].sort((a, b) => (b.energyKj ?? 0) - (a.energyKj ?? 0))[0];
}
