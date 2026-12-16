import type { DayFacts, HourlyConditions, Spot } from '@tonnta/types';

import { isDaylight, isDaylightHour, sunTimes } from './daylight';
import { isForecastFresh } from './freshness';
import { seaBandPath, seaBands } from './sea-bands';
import { summarizeDayFacts } from './summary';
import { WIND_STATE_LABEL } from './surf-facts';
import { formatHour } from './time-format';
import { isThunderstorm } from './weather';

export const CHART_HOURS = 24;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export interface SurfChartHour {
  time: string;
  daylight: boolean;
  waveHeightM?: number;
  windSpeedKmh?: number;
}

export interface SurfDay {
  bands?: { path: string; opacity: number }[];
  date: string;
  maxWaveHeightM?: number;
}

type SurfForecast =
  | { status: 'stale' }
  | {
      status: 'fresh';
      current: HourlyConditions | undefined;
      dark: boolean;
      sunrise: string | undefined;
      firstLight: HourlyConditions | undefined;
      hours: SurfChartHour[];
      days: SurfDay[];
    };

/** Lightning in the current hour, stated as a forecast fact. */
export const THUNDERSTORM_NOTICE = 'Thunderstorms forecast for this hour. Lightning risk.';
/** Lightning forecast for the first-light hour shown after dark. */
export const FIRST_LIGHT_THUNDERSTORM_NOTICE =
  'Thunderstorms forecast at first light. Lightning risk.';

export interface SurfNoticesInput {
  refreshWarning: string | undefined;
  /** Forecast hours to check for a thunderstorm now; empty when the forecast is too old. */
  forecast: readonly HourlyConditions[];
  now: number;
  firstLight?: HourlyConditions | undefined;
}

/**
 * Notices shown above the surf facts. A refresh warning shows even when the
 * forecast itself is too old to show. A thunderstorm shows when any forecast
 * interval covering now has one, whatever minute it starts on, and when the
 * first-light hour has one.
 */
export function surfNotices({
  refreshWarning,
  forecast,
  now,
  firstLight,
}: SurfNoticesInput): string[] {
  const notices: string[] = [];
  if (refreshWarning !== undefined) notices.push(refreshWarning);
  const stormNow = forecast.some((hour) => {
    const start = Date.parse(hour.time);
    return start <= now && now < start + HOUR_MS && isThunderstorm(hour);
  });
  if (stormNow) notices.push(THUNDERSTORM_NOTICE);
  if (firstLight !== undefined && isThunderstorm(firstLight))
    notices.push(FIRST_LIGHT_THUNDERSTORM_NOTICE);
  return notices;
}

export function surfChartHourLabel(hour: SurfChartHour, timezone: string): string {
  const forecast =
    hour.waveHeightM === undefined || hour.windSpeedKmh === undefined
      ? 'Forecast unavailable'
      : `Waves ${hour.waveHeightM.toFixed(1)} metres, wind ${Math.round(hour.windSpeedKmh)} kilometres per hour`;
  const daylight = hour.daylight ? 'Daylight' : 'Outside full daylight hours';
  return `${formatHour(hour.time, timezone)}. ${forecast}. ${daylight}.`;
}

function nextSunrise(spot: Spot, now: number): number | undefined {
  for (const at of [now, now + DAY_MS / 2, now + DAY_MS]) {
    const { sunrise } = sunTimes(at, spot.latitude, spot.longitude);
    if (sunrise !== undefined && sunrise > now) return sunrise;
  }
  return undefined;
}

function localDateFormat(timezone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export interface SurfDayHour {
  reading: HourlyConditions;
  time: string;
  /** "0.6 m · 5 s · wind 12 km/h offshore · gusts 20 km/h" */
  facts: string;
}

export interface SurfDayDetail {
  range?: DayFacts;
  date: string;
  sunrise?: string;
  sunset?: string;
  /** Full daylight hours of the day with forecast data, from the current hour on. */
  hours: SurfDayHour[];
}

/** One day's daylight hours, for the detail under the seven-day tiles. */
export function surfDayDetail(
  forecast: HourlyConditions[],
  spot: Spot,
  date: string,
  now: number
): SurfDayDetail {
  const currentStart = Math.floor(now / HOUR_MS) * HOUR_MS;
  const localDate = localDateFormat(spot.timezone);
  const { sunrise, sunset } = sunTimes(
    Date.parse(`${date}T12:00:00Z`),
    spot.latitude,
    spot.longitude
  );
  const readings = forecast
    .filter((hour) => {
      const at = Date.parse(hour.time);
      return (
        Number.isFinite(at) &&
        at >= currentStart &&
        localDate.format(at) === date &&
        isDaylightHour(hour.time, spot)
      );
    })
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const range = summarizeDayFacts(readings, spot)[0];
  const hours = readings.map((hour): SurfDayHour => {
    const facts = `${hour.waveHeightM.toFixed(1)} m · ${Math.round(hour.wavePeriodS)} s · wind ${Math.round(hour.windSpeedKmh)} km/h ${WIND_STATE_LABEL[hour.windState]} · gusts ${Math.round(hour.windGustKmh)} km/h`;
    return { time: hour.time, facts, reading: hour };
  });
  return {
    date,
    ...(range === undefined ? {} : { range }),
    ...(sunrise === undefined ? {} : { sunrise: new Date(sunrise).toISOString() }),
    ...(sunset === undefined ? {} : { sunset: new Date(sunset).toISOString() }),
    hours,
  };
}

export function selectedSurfDay(days: SurfDay[], date: string | undefined) {
  return days.find((day) => day.date === date && day.maxWaveHeightM !== undefined);
}

function dailyWaves(forecast: HourlyConditions[], spot: Spot, currentStart: number): SurfDay[] {
  const localDate = localDateFormat(spot.timezone);
  const firstDate = Date.parse(localDate.format(currentStart));
  const peaks = new Map<string, HourlyConditions>();
  for (const hour of forecast) {
    const at = Date.parse(hour.time);
    if (at < currentStart || !Number.isFinite(at)) continue;
    const date = localDate.format(at);
    const peak = peaks.get(date);
    if (peak === undefined || hour.waveHeightM > peak.waveHeightM) peaks.set(date, hour);
  }
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(firstDate + index * DAY_MS).toISOString().slice(0, 10);
    const peak = peaks.get(date);
    if (peak === undefined) return { date };
    return {
      date,
      maxWaveHeightM: peak.waveHeightM,
      bands: seaBands(peak).map((band) => ({
        path: seaBandPath(band, 340),
        opacity: band.opacity,
      })),
    };
  });
}

export function surfForecastAt(
  forecast: HourlyConditions[],
  spot: Spot,
  loadedAt: number,
  now: number
): SurfForecast {
  if (!isForecastFresh(loadedAt, now)) return { status: 'stale' };

  const currentStart = Math.floor(now / HOUR_MS) * HOUR_MS;
  const byTime = new Map(forecast.map((hour) => [Date.parse(hour.time), hour]));
  const dark = !isDaylight(now, spot.latitude, spot.longitude);
  const nextLight = dark ? nextSunrise(spot, now) : undefined;
  const firstLightStart =
    nextLight === undefined ? undefined : Math.floor(nextLight / HOUR_MS) * HOUR_MS;
  const firstLight = firstLightStart === undefined ? undefined : byTime.get(firstLightStart);
  const hours = Array.from({ length: CHART_HOURS }, (_, index): SurfChartHour => {
    const at = currentStart + index * HOUR_MS;
    const time = new Date(at).toISOString();
    const slot = { time, daylight: isDaylightHour(time, spot) };
    const hour = byTime.get(at);
    if (hour === undefined) return slot;
    return { ...slot, waveHeightM: hour.waveHeightM, windSpeedKmh: hour.windSpeedKmh };
  });

  return {
    status: 'fresh',
    current: byTime.get(currentStart),
    dark,
    sunrise: nextLight === undefined ? undefined : new Date(nextLight).toISOString(),
    firstLight,
    hours,
    days: dailyWaves(forecast, spot, currentStart),
  };
}
