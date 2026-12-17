import type { HourlyConditions } from '@tonnta/types';

const HOUR_MS = 3_600_000;
const MAX_HOURS = 7 * 24;

export interface WaveHour {
  timeMs: number;
  /** ISO 8601, UTC. */
  time: string;
  /** Set on the first column of each local day, for example "Wed 16". */
  dayLabel?: string;
  /** Absent when the forecast has no value for this hour. */
  conditions?: HourlyConditions;
}

export interface WaveTimeline {
  hours: WaveHour[];
  /** Top of the wave axis in metres, the same for every hour. */
  scaleM: number;
}

const SCALE_STEPS_M = [1, 1.5, 3, 6, 9, 15, 30];

function axisTop(tallestM: number): number {
  return SCALE_STEPS_M.find((step) => step >= tallestM) ?? Math.ceil(tallestM);
}

/** Every hour from the one in progress to the end of the forecast, with gaps kept as gaps. */
export function buildWaveTimeline(
  forecast: readonly HourlyConditions[],
  timezone: string,
  now: number
): WaveTimeline {
  const start = Math.floor(now / HOUR_MS) * HOUR_MS;
  const byTime = new Map<number, HourlyConditions>();
  for (const hour of forecast) {
    const timeMs = Date.parse(hour.time);
    if (timeMs >= start && timeMs % HOUR_MS === 0) byTime.set(timeMs, hour);
  }
  if (byTime.size === 0) return { hours: [], scaleM: axisTop(0) };
  const end = Math.min(Math.max(...byTime.keys()), start + (MAX_HOURS - 1) * HOUR_MS);

  const dayFormat = new Intl.DateTimeFormat('en-IE', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
  });
  const hours: WaveHour[] = [];
  let tallest = 0;
  let lastDay = '';
  for (let timeMs = start; timeMs <= end; timeMs += HOUR_MS) {
    const slot: WaveHour = { timeMs, time: new Date(timeMs).toISOString() };
    const day = dayFormat.format(timeMs);
    if (day !== lastDay) slot.dayLabel = day;
    lastDay = day;
    const conditions = byTime.get(timeMs);
    if (conditions !== undefined) {
      slot.conditions = conditions;
      tallest = Math.max(
        tallest,
        conditions.waveHeightM,
        conditions.primarySwell?.heightM ?? 0,
        conditions.secondarySwell?.heightM ?? 0
      );
    }
    hours.push(slot);
  }
  return { hours, scaleM: axisTop(tallest) };
}
