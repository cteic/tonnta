import type { HourlyConditions, TideEvent, TideGaugeReading } from '@tonnta/types';

const HOUR_MS = 3_600_000;

export interface ForecastSlot {
  timeMs: number;
  dayKey: string;
  clock: string;
  offset: string;
  hour?: HourlyConditions;
  tides: TideEvent[];
}

export interface ForecastDay {
  key: string;
  label: string;
  index: number;
  heights: (number | undefined)[];
}

export function buildForecastTimeline(
  hours: readonly HourlyConditions[],
  tides: readonly TideEvent[],
  timezone: string
): { slots: ForecastSlot[]; days: ForecastDay[]; scale: number } {
  const hourByTime = new Map<number, HourlyConditions>();
  for (const hour of hours) {
    const timeMs = Date.parse(hour.time);
    if (Number.isFinite(timeMs) && timeMs % HOUR_MS === 0) hourByTime.set(timeMs, hour);
  }
  const times = [...hourByTime.keys()].sort((a, b) => a - b);
  const first = times[0];
  const last = times.at(-1);
  if (first === undefined || last === undefined || last - first > 7 * 24 * HOUR_MS) {
    return { slots: [], days: [], scale: 1 };
  }
  const tidesByHour = new Map<number, TideEvent[]>();
  for (const tide of tides) {
    const time = Date.parse(tide.time);
    if (!Number.isFinite(time) || !Number.isFinite(tide.heightM)) continue;
    const slot = Math.floor(time / HOUR_MS) * HOUR_MS;
    const events = tidesByHour.get(slot) ?? [];
    events.push(tide);
    tidesByHour.set(slot, events);
  }
  const date = new Intl.DateTimeFormat('en-IE', { timeZone: timezone, dateStyle: 'full' });
  const button = new Intl.DateTimeFormat('en-IE', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const clock = new Intl.DateTimeFormat('en-IE', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'shortOffset',
  });
  const slots: ForecastSlot[] = [];
  const days: ForecastDay[] = [];
  let tallest = 0;
  for (let timeMs = first; timeMs <= last; timeMs += HOUR_MS) {
    const dayKey = date.format(timeMs);
    const hour = hourByTime.get(timeMs);
    const clockParts = clock.formatToParts(timeMs);
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      clockParts.find((p) => p.type === type)?.value ?? '';
    let day = days.at(-1);
    if (day?.key !== dayKey) {
      day = { key: dayKey, label: button.format(timeMs), index: slots.length, heights: [] };
      days.push(day);
    }
    day.heights.push(hour?.waveHeightM);
    slots.push({
      timeMs,
      dayKey,
      clock: `${part('hour')}:${part('minute')}`,
      offset: part('timeZoneName').replace(/^GMT\+0$/, 'GMT'),
      ...(hour === undefined ? {} : { hour }),
      tides: tidesByHour.get(timeMs) ?? [],
    });
    if (hour !== undefined) {
      tallest = Math.max(
        tallest,
        hour.waveHeightM,
        hour.primarySwell?.heightM ?? 0,
        hour.secondarySwell?.heightM ?? 0
      );
    }
  }
  // At least three labelled steps, identical for all visible and future days.
  const scale =
    [1.5, 3, 6, 9, 15, 30].find((candidate) => candidate >= tallest) ?? Math.ceil(tallest / 3) * 3;
  return { slots, days, scale };
}

export function initialForecastSlot(slots: readonly ForecastSlot[], at: number): number {
  const start = slots[0]?.timeMs ?? at;
  return Math.max(0, Math.min(slots.length - 1, Math.floor((at - start) / HOUR_MS)));
}

export function slotOnDay(
  slots: readonly ForecastSlot[],
  day: ForecastDay,
  from: ForecastSlot | undefined
): number {
  if (from === undefined) return day.index;
  const exact = slots.findIndex(
    (slot) => slot.dayKey === day.key && slot.clock === from.clock && slot.offset === from.offset
  );
  if (exact !== -1) return exact;
  const sameClock = slots.findIndex((slot) => slot.dayKey === day.key && slot.clock === from.clock);
  if (sameClock !== -1) return sameClock;
  return day.index;
}

interface TidePlotPoint {
  timeMs: number;
  levelM: number;
}

/** Fit one tide scale to the supplied station prediction; split at an absent interval. */
export function buildTideTrace(
  samples: readonly TideGaugeReading[],
  startMs: number,
  endMs: number
): { runs: TidePlotPoint[][]; exact: Map<number, number>; low: number; high: number } {
  const valid = new Map<number, number>();
  for (const sample of samples) {
    const timeMs = Date.parse(sample.time);
    if (timeMs >= startMs && timeMs <= endMs && Number.isFinite(sample.levelM)) {
      valid.set(timeMs, sample.levelM);
    }
  }
  const points = [...valid.entries()]
    .sort(([a], [b]) => a - b)
    .map(([timeMs, levelM]) => ({ timeMs, levelM }));
  const runs: TidePlotPoint[][] = [];
  let previous: number | undefined;
  let run: TidePlotPoint[] = [];
  for (const point of points) {
    if (previous !== undefined && point.timeMs - previous > 5 * 60_000) {
      runs.push(run);
      run = [];
    }
    run.push(point);
    previous = point.timeMs;
  }
  if (run.length) runs.push(run);
  const levels = points.map((point) => point.levelM);
  return {
    runs: runs.map((r) =>
      r.filter((point, i) => i === 0 || i === r.length - 1 || point.timeMs % (15 * 60_000) === 0)
    ),
    exact: valid,
    low: levels.length ? Math.min(...levels) - 0.1 : 0,
    high: levels.length ? Math.max(...levels) + 0.1 : 1,
  };
}

export const DAY_PARTS = [
  { id: 'morning', label: 'Morning', hours: '06:00–12:00' },
  { id: 'afternoon', label: 'Afternoon', hours: '12:00–18:00' },
  { id: 'night', label: 'Night', hours: '00:00–06:00 & 18:00–24:00' },
] as const;

export type DayPart = (typeof DAY_PARTS)[number]['id'];

interface DayPartPeak {
  heightM: number;
  periodS: number;
  index: number;
}

export interface DayPartForecast {
  id: DayPart;
  label: string;
  hours: string;
  /** A real forecast hour, never a mix of the maximum height and a different hour's period. */
  peak?: DayPartPeak;
  /** If the part has gaps we can still open the hourly grid at its first available slot. */
  firstIndex?: number;
}

function dayPartOf(clock: string): DayPart {
  const hour = Number(clock.slice(0, 2));
  if (hour < 6 || hour >= 18) return 'night';
  return hour < 12 ? 'morning' : 'afternoon';
}

/** Each calendar date owns its own night hours, including both DST hours when clocks go back. */
export function summarizeDayParts(
  slots: readonly ForecastSlot[],
  dayKey: string
): DayPartForecast[] {
  return DAY_PARTS.map(({ id, label, hours }) => {
    const result: DayPartForecast = { id, label, hours };
    slots.forEach((slot, index) => {
      if (slot.dayKey !== dayKey || dayPartOf(slot.clock) !== id) return;
      result.firstIndex ??= index;
      const hour = slot.hour;
      if (
        hour === undefined ||
        (result.peak !== undefined && result.peak.heightM >= hour.waveHeightM)
      )
        return;
      result.peak = { heightM: hour.waveHeightM, periodS: hour.wavePeriodS, index };
    });
    return result;
  });
}
