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
  const tomorrow = localDate(nowMs + 86_400_000, timezone);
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

/**
 * The prediction station as people would say it. Stations the Marine
 * Institute models rather than measures are marked as modelled.
 */
export function tideStationLabel(stationId: string): string {
  const modelled = stationId.endsWith('_MODELLED');
  const name = stationId.replace(/_MODELLED$/, '').replaceAll('_', ' ');
  return modelled ? `${name} (modelled)` : name;
}
