import type {
  Board,
  BuoyObservation,
  DayFacts,
  HourlyConditions,
  TideEvent,
  WindState,
} from '@tonnta/types';

import { isBuoyFresh } from './freshness';
import { formatHour } from './time-format';

export const WIND_STATE_LABEL: Record<WindState, string> = {
  offshore: 'offshore',
  'cross-off': 'cross-off',
  cross: 'cross-shore',
  'cross-on': 'cross-on',
  onshore: 'onshore',
  glassy: 'glassy',
};

export const BOARD_LABEL: Record<Board, string> = {
  sup: 'SUP',
  foamie: 'Foamie',
  longboard: 'Longboard',
};

const COMPASS_POINTS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];

export function compassPoint(degrees: number): string {
  const index = Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS_POINTS[index] ?? 'N';
}

/**
 * The surf site and app show facts and lets the surfer decide. These formatters turn
 * the forecast hour into plain values. Nothing here says whether to go: no
 * verdict, no reason sentence, no positive state. A missing value reads
 * "Unknown", never a default.
 */

export const UNKNOWN = 'Unknown';

export interface SurfHourFacts {
  /** "0.8m" */
  waveHeight: string;
  /** "9s" */
  wavePeriod: string;
  /** "14km/h" */
  windSpeed: string;
  /** "22km/h" */
  windGust: string;
  /** "WSW" */
  windDirection: string;
  /** Wind against the beach: "offshore", "cross-shore", "onshore" and so on. */
  windState: string;
  /** "12.4°C" */
  seaTemp: string;
}

function finite(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value);
}

function formatOr(value: number | undefined, format: (value: number) => string): string {
  return finite(value) ? format(value) : UNKNOWN;
}

export function surfHourFacts(hour: HourlyConditions | undefined): SurfHourFacts {
  return {
    waveHeight: formatOr(hour?.waveHeightM, (value) => `${value.toFixed(1)}m`),
    wavePeriod: formatOr(hour?.wavePeriodS, (value) => `${Math.round(value)}s`),
    windSpeed: formatOr(hour?.windSpeedKmh, (value) => `${Math.round(value)}km/h`),
    windGust: formatOr(hour?.windGustKmh, (value) => `${Math.round(value)}km/h`),
    windDirection: formatOr(hour?.windDirectionDeg, compassPoint),
    windState: hour === undefined ? UNKNOWN : WIND_STATE_LABEL[hour.windState],
    seaTemp: formatOr(hour?.seaTempC, (value) => `${value.toFixed(1)}°C`),
  };
}

/** One line of the hour's facts, for heroes that print a single row. */
export function surfFactsLine(facts: SurfHourFacts): string {
  return [
    `waves ${facts.waveHeight} @ ${facts.wavePeriod}`,
    `wind ${facts.windSpeed} ${facts.windDirection}, ${facts.windState}`,
    `gusts ${facts.windGust}`,
    `sea ${facts.seaTemp}`,
  ].join(' · ');
}

/** Chip-sized wind-state words; the full ones wrap a row of chips. */
export const WIND_STATE_SHORT: Record<WindState, string> = {
  offshore: 'off',
  'cross-off': 'x-off',
  cross: 'cross',
  'cross-on': 'x-on',
  onshore: 'on',
  glassy: 'glassy',
};

export interface SurfChip {
  /** "1.4m" or "27" */
  value: string;
  /** "@ 6s" or "km/h x-off" */
  label: string;
}

/** The forecast hour as the hero's two glass chips: waves and wind. */
export function surfChips(hour: HourlyConditions): SurfChip[] {
  return [
    { value: `${hour.waveHeightM.toFixed(1)}m`, label: `@ ${Math.round(hour.wavePeriodS)}s` },
    {
      value: `${Math.round(hour.windSpeedKmh)}`,
      label: `km/h ${WIND_STATE_SHORT[hour.windState]}`,
    },
  ];
}

/** Show a recent, measured offshore wave height, not a live beach prediction. */
export function buoyChip(buoy: BuoyObservation | undefined, now: number): SurfChip | undefined {
  if (
    buoy?.waveHeightM === undefined ||
    !Number.isFinite(buoy.waveHeightM) ||
    !isBuoyFresh(buoy.time, now)
  ) {
    return undefined;
  }
  return { value: `${buoy.waveHeightM.toFixed(2)} m`, label: `${buoy.stationId} buoy` };
}

/** The next high or low tide as a hero chip, in the spot's own clock. */
export function tideChip(tide: TideEvent | undefined, timezone: string): SurfChip | undefined {
  if (tide === undefined) return undefined;
  return { value: formatHour(tide.time, timezone), label: `${tide.kind} tide` };
}

/** The first tide still to come, so a turn that has passed never shows as next. */
export function nextTideAfter(tides: TideEvent[], nowMs: number): TideEvent | undefined {
  return tides.find((tide) => Date.parse(tide.time) > nowMs);
}

const DAY_MS = 86_400_000;

/** How much tide the hourly strip asks for: one full tide back, then the week ahead. */
export const TIDE_SERIES_PAST_HOURS = 13;
export const TIDE_SERIES_DAYS = 7;

/** The tides still to come in the next `days`, from a series that may start in the past. */
export function upcomingTides(series: readonly TideEvent[], nowMs: number, days = 3): TideEvent[] {
  return series.filter((tide) => {
    const timeMs = Date.parse(tide.time);
    return timeMs >= nowMs && timeMs <= nowMs + days * DAY_MS;
  });
}

/** The board tag text, or undefined when the engine gives no board. */
export function boardTag(board: Board | undefined): string | undefined {
  return board === undefined ? undefined : BOARD_LABEL[board];
}

export interface DayFactsText {
  waves: string;
  period: string;
  wind: string;
  gusts: string;
}

function range(min: number, max: number, digits: number, unit: string): string {
  const low = min.toFixed(digits);
  const high = max.toFixed(digits);
  return low === high ? `${low}${unit}` : `${low}–${high}${unit}`;
}

export function dayFactsText(day: DayFacts): DayFactsText {
  return {
    waves: range(day.minWaveHeightM, day.maxWaveHeightM, 1, 'm'),
    period: range(day.minWavePeriodS, day.maxWavePeriodS, 0, 's'),
    wind: `${range(day.minWindSpeedKmh, day.maxWindSpeedKmh, 0, 'km/h')} ${compassPoint(day.windDirectionDeg)}`,
    gusts: `${Math.round(day.maxWindGustKmh)}km/h`,
  };
}

export function daylightRangeLine(day: DayFacts): string {
  const text = dayFactsText(day);
  return `Daylight range · waves ${text.waves} · period ${text.period} · wind ${text.wind} · gusts to ${text.gusts}`;
}
