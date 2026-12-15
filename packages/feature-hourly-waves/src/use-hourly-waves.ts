import { useMemo, useState } from 'react';

import type { HourlyConditions } from '@tonnta/types';

import { buildWaveTimeline } from './timeline';
import type { WaveHour, WaveTimeline } from './timeline';

const HOUR_MS = 3_600_000;

/** The column for a chosen hour. An hour that has passed, or none, gives the first column. */
export function selectedIndexOf(
  hours: readonly WaveHour[],
  selectedMs: number | undefined
): number {
  return Math.max(
    0,
    hours.findIndex((hour) => hour.timeMs === selectedMs)
  );
}

/** The column `steps` away, stopping at either end. */
export function steppedIndex(count: number, index: number, steps: number): number {
  return Math.min(Math.max(index + steps, 0), Math.max(count - 1, 0));
}

export interface HourlyWaves extends WaveTimeline {
  selectedIndex: number;
  selected: WaveHour | undefined;
  select: (index: number) => void;
}

/** The strip's hours and the chosen one. The choice stays on its hour as time passes. */
export function useHourlyWaves(
  forecast: readonly HourlyConditions[],
  timezone: string,
  now: number
): HourlyWaves {
  const currentHour = Math.floor(now / HOUR_MS) * HOUR_MS;
  const timeline = useMemo(
    () => buildWaveTimeline(forecast, timezone, currentHour),
    [forecast, timezone, currentHour]
  );
  const [selectedMs, setSelectedMs] = useState<number>();
  const selectedIndex = selectedIndexOf(timeline.hours, selectedMs);
  return {
    ...timeline,
    selectedIndex,
    selected: timeline.hours[selectedIndex],
    select: (index) => setSelectedMs(timeline.hours[index]?.timeMs),
  };
}
