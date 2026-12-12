import {
  compassPoint,
  getSpot,
  isConditionsTimeline,
  isDaylightHour,
  isForecastFresh,
  MAX_FORECAST_AGE_MS,
} from '@tonnta/data';
import type { ConditionsTimeline, HourConditions } from '@tonnta/data';
import { colors } from '@tonnta/ui/theme';

import { formatDayName, formatHour, WIND_STATE_LABEL } from '../lib/format';
import type { ConditionsWidgetProps } from './conditions-widget-props';

/** The worker's schema version 3 timeline. Decoding lives in `@tonnta/data`, shared with the worker. */
export type { ConditionsTimeline, HourConditions };
export { isConditionsTimeline };

export interface WidgetTimelineEntry {
  date: Date;
  props: ConditionsWidgetProps;
}

const HOUR_MS = 3_600_000;
const FALLBACK_TIMEZONE = 'Europe/Dublin';

export function unavailableWidgetProps(spotName = 'Tonnta'): ConditionsWidgetProps {
  return {
    status: 'unavailable',
    eyebrow: '',
    waves: 'Update needed',
    wind: '',
    note: 'Conditions are unknown until the next update.',
    footer: spotName,
    background: colors.seaNight,
    headlineColor: colors.inkOnDark,
    textColor: colors.inkOnDark,
    mutedColor: colors.mutedOnDark,
  };
}

function hourFooter(hour: HourConditions, spotName: string, timezone: string): string {
  const range = `${formatHour(hour.time, timezone)}–${formatHour(hour.validUntil, timezone)}`;
  return `${spotName} · ${formatDayName(hour.time, timezone)} ${range}`;
}

export function wavesLine(hour: HourConditions): string {
  return `${hour.waveHeightM.toFixed(1)}m @ ${Math.round(hour.wavePeriodS)}s`;
}

export function windLine(hour: HourConditions): string {
  return `${Math.round(hour.windSpeedKmh)}km/h ${compassPoint(hour.windDirectionDeg)} ${WIND_STATE_LABEL[hour.windState]} · gusts ${Math.round(hour.windGustKmh)}km/h`;
}

function factsProps(
  hour: HourConditions,
  spotName: string,
  irishName: string | undefined,
  timezone: string,
  dark: boolean
): ConditionsWidgetProps {
  return {
    status: dark ? 'dark' : 'forecast',
    eyebrow: dark ? 'Dorcha · Dark' : (irishName ?? spotName),
    waves: wavesLine(hour),
    wind: windLine(hour),
    note: dark ? 'Outside full daylight. Forecast values only.' : 'Forecast values only.',
    footer: hourFooter(hour, spotName, timezone),
    background: dark ? colors.seaNight : colors.harbour,
    headlineColor: colors.inkOnDark,
    textColor: colors.inkOnDark,
    mutedColor: colors.mutedOnDark,
  };
}

/**
 * A bounded iOS timeline. Gaps and the end always get an unavailable entry,
 * and source freshness expires after one hour even if the forecast spans days.
 * `now` is explicit at refresh; its default keeps this projection deterministic.
 */
export function toTimelineEntries(
  timeline: ConditionsTimeline,
  now = Date.parse(timeline.generatedAt)
): WidgetTimelineEntry[] {
  if (!Number.isFinite(now)) return [];
  const unavailable = unavailableWidgetProps(timeline.spot.name);
  const fallback = [{ date: new Date(now), props: unavailable }];
  if (!isConditionsTimeline(timeline) || !isForecastFresh(Date.parse(timeline.generatedAt), now))
    return fallback;
  const spot = getSpot(timeline.spot.id);
  if (spot === undefined) return fallback;
  const timezone = spot.timezone ?? FALLBACK_TIMEZONE;
  const expires = Date.parse(timeline.generatedAt) + MAX_FORECAST_AGE_MS;
  const entries = new Map<number, ConditionsWidgetProps>();
  entries.set(now, unavailable);
  for (const hour of timeline.hours) {
    const start = Date.parse(hour.time);
    const end = Math.min(start + HOUR_MS, expires, Date.parse(hour.validUntil));
    if (end <= now || start >= expires) continue;
    const date = Math.max(start, now);
    const clipped = { ...hour, validUntil: new Date(end).toISOString() };
    const daylight = isDaylightHour(hour.time, spot) && hour.daylight;
    entries.set(
      date,
      factsProps(clipped, timeline.spot.name, timeline.spot.irishName, timezone, !daylight)
    );
    entries.set(end, unavailable);
  }
  return [...entries.entries()]
    .sort(([a], [b]) => a - b)
    .map(([date, props]) => ({ date: new Date(date), props }));
}

/** Never substitute a future entry for current conditions. */
export function currentEntry(
  entries: WidgetTimelineEntry[],
  now: number
): WidgetTimelineEntry | undefined {
  return entries.filter((entry) => entry.date.getTime() <= now).at(-1);
}

/**
 * Android snapshots cannot schedule expiry, so they show the hour's facts
 * with the hour named in the footer, and nothing else.
 */
export function toAndroidSnapshot(
  timeline: ConditionsTimeline,
  now: number
): ConditionsWidgetProps {
  const entry = currentEntry(toTimelineEntries(timeline, now), now);
  if (entry === undefined || entry.props.status === 'unavailable')
    return unavailableWidgetProps(timeline.spot.name);
  return {
    ...entry.props,
    note: 'Forecast for the hour below. Open Tonnta for the latest.',
  };
}

export const FETCH_TIMEOUT_MS = 15_000;

export async function fetchConditionsTimeline(
  url: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<ConditionsTimeline> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Conditions endpoint: no response within ${timeoutMs}ms`));
    }, timeoutMs);
  });
  const read = async () => {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Conditions endpoint: HTTP ${response.status}`);
    const body: unknown = await response.json();
    if (!isConditionsTimeline(body))
      throw new Error('Conditions endpoint: unexpected response shape');
    return body;
  };
  try {
    return await Promise.race([read(), deadline]);
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error(`Conditions endpoint: no response within ${timeoutMs}ms`);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
