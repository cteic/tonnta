import type { HourlyConditions, Spot } from '@tonnta/types';

import { currentHourOf } from './current-hour';
import { isDaylight, isDaylightHour, sunTimes } from './daylight';
import { formatHour } from './time-format';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * What the home screen leads with. In daylight, the facts for the hour in
 * progress. After dark: the next sunrise and the facts for the first light
 * hour. Facts only: a headline never carries a verdict.
 */
export type Headline =
  | { kind: 'hour'; hour: HourlyConditions }
  | {
      kind: 'dark';
      /** The next sunrise, ISO, when the sun rises at all. */
      sunrise?: string;
      firstLight?: { hour: HourlyConditions };
    }
  | { kind: 'none' };

function nextSunrise(now: number, spot: Spot): string | undefined {
  for (const at of [now, now + DAY_MS / 2, now + DAY_MS]) {
    const { sunrise } = sunTimes(at, spot.latitude, spot.longitude);
    if (sunrise !== undefined && sunrise > now) return new Date(sunrise).toISOString();
  }
  return undefined;
}

export function headlineFor(hours: HourlyConditions[], spot: Spot, now: number): Headline {
  const hour = currentHourOf(hours, now);
  if (hour === undefined || Date.parse(hour.time) > now || Date.parse(hour.time) + 3_600_000 <= now)
    return { kind: 'none' };
  if (!Number.isFinite(now)) return { kind: 'none' };
  if (isDaylight(now, spot.latitude, spot.longitude)) {
    return { kind: 'hour', hour };
  }
  const dark: Extract<Headline, { kind: 'dark' }> = { kind: 'dark' };
  const sunrise = nextSunrise(now, spot);
  if (sunrise !== undefined) dark.sunrise = sunrise;
  const sunriseHour =
    sunrise === undefined ? undefined : Math.floor(Date.parse(sunrise) / HOUR_MS) * HOUR_MS;
  const light =
    sunriseHour === undefined
      ? hours.find(
          (candidate) => Date.parse(candidate.time) > now && isDaylightHour(candidate.time, spot)
        )
      : hours.find((candidate) => Date.parse(candidate.time) === sunriseHour);
  if (light !== undefined) dark.firstLight = { hour: light };
  return dark;
}

/**
 * The time a first-light preview is labelled with. The first-light hour usually
 * starts before sunrise and is partly dark, so the label gives sunrise and says
 * the preview holds only from then: "from 08:10".
 */
export function firstLightLabel(
  hourTime: string,
  sunrise: string | undefined,
  timezone: string
): string {
  return sunrise !== undefined && Date.parse(sunrise) > Date.parse(hourTime)
    ? `from ${formatHour(sunrise, timezone)}`
    : formatHour(hourTime, timezone);
}
