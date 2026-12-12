import type { TideEvent } from '@tonnta/types';

export interface TideRow {
  time: string;
  kind: 'high' | 'low';
  /** Height relative to mean sea level, signed, e.g. "+1.9 m". */
  height: string;
  /** True once the turn has passed, so the screen can dim it. */
  past: boolean;
}

export interface TideDay {
  /** Local date, YYYY-MM-DD. */
  date: string;
  label: 'Today' | 'Tomorrow';
  rows: TideRow[];
}

/** The local calendar date of `ms` in `timezone`, as YYYY-MM-DD. */
export function localDate(ms: number, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

export function nextDate(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

/** A height against mean sea level, always signed so "below" can't be misread. */
export function signedHeight(heightM: number): string {
  const rounded = Math.round(heightM * 10) / 10;
  let sign = '';
  if (rounded > 0) sign = '+';
  if (rounded < 0) sign = '−';
  return `${sign}${Math.abs(rounded).toFixed(1)} m`;
}

/**
 * Today's and tomorrow's high and low tides in the spot's own time zone,
 * in time order. Turns that have passed today stay listed but are marked.
 */
export function tideDays(tides: TideEvent[], timezone: string, nowMs: number): TideDay[] {
  const today = localDate(nowMs, timezone);
  const tomorrow = nextDate(today);
  const sorted = [...tides].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const days: TideDay[] = [
    { date: today, label: 'Today', rows: [] },
    { date: tomorrow, label: 'Tomorrow', rows: [] },
  ];
  for (const tide of sorted) {
    const ms = Date.parse(tide.time);
    if (!Number.isFinite(ms)) continue;
    const day = days.find((candidate) => candidate.date === localDate(ms, timezone));
    day?.rows.push({
      time: tide.time,
      kind: tide.kind,
      height: signedHeight(tide.heightM),
      past: ms <= nowMs,
    });
  }
  return days;
}

/** The prediction station as people would say it: "Union_Hall" reads "Union Hall". */
export function tideStationLabel(stationId: string): string {
  return stationId.replaceAll('_', ' ');
}

export function tideRowLabel(row: TideRow, hour: string): string {
  const kind = row.kind === 'high' ? 'High' : 'Low';
  return `${kind} tide at ${hour}, ${row.height} against mean sea level${row.past ? ', passed' : ''}`;
}

export type TideTableStatus = 'no-station' | 'loading' | 'unavailable' | 'ready';

export function tideTableStatus(
  hasStation: boolean,
  loaded: boolean,
  failed: boolean,
  days: TideDay[]
): TideTableStatus {
  if (!hasStation) return 'no-station';
  if (days.some((day) => day.rows.length > 0)) return 'ready';
  if (loaded || failed) return 'unavailable';
  return 'loading';
}
