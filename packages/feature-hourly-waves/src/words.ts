import {
  compassPoint,
  estimateWaveEnergyKj,
  formatDayName,
  formatHour,
  WIND_STATE_LABEL,
} from '@tonnta/data';
import type { HourlyConditions, SwellComponent } from '@tonnta/types';

import { tideLevelAt, tideTrendAt } from './tide';
import type { TideCurve, TideMark } from './tide';
import type { WaveHour } from './timeline';

const NONE = '–';

export function energyText(conditions: HourlyConditions | undefined): string {
  if (conditions === undefined) return NONE;
  const energy = estimateWaveEnergyKj(conditions.waveHeightM, conditions.wavePeriodS);
  if (energy === undefined) return NONE;
  return energy > 0 && energy < 1 ? '<1' : String(Math.round(energy));
}

export interface HourColumnWords {
  clock: string;
  height: string;
  /** Where the waves come from, for example "SE". */
  waveFrom: string;
  /** Degrees to turn an upward arrow so it points where the waves travel. */
  waveArrowDeg?: number;
  energy: string;
  wind: string;
  /** Degrees to turn an upward arrow so it points where the wind blows. */
  windArrowDeg?: number;
  /** Where the wind comes from, for example "SW". */
  windFrom: string;
  /** How the wind meets the beach, short enough for the column, for example "offshore" or "cross". */
  windState: string;
}

/** The few words under each wave. */
export function hourColumnWords(hour: WaveHour, timezone: string): HourColumnWords {
  const { conditions } = hour;
  const clock = formatHour(hour.time, timezone);
  if (conditions === undefined)
    return {
      clock,
      height: NONE,
      waveFrom: NONE,
      energy: NONE,
      wind: NONE,
      windFrom: NONE,
      windState: '',
    };
  return {
    clock,
    height: conditions.waveHeightM.toFixed(1),
    waveFrom: compassPoint(conditions.waveDirectionDeg),
    waveArrowDeg: (conditions.waveDirectionDeg + 180) % 360,
    energy: energyText(conditions),
    wind: String(Math.round(conditions.windSpeedKmh)),
    windArrowDeg: (conditions.windDirectionDeg + 180) % 360,
    windFrom: compassPoint(conditions.windDirectionDeg),
    windState: WIND_STATE_LABEL[conditions.windState].replace('-shore', ''),
  };
}

/** For example "0.8 m · 9 s · from SE", or "Not available". */
export function swellText(swell: SwellComponent | undefined): string {
  const parts: string[] = [];
  if (swell?.heightM !== undefined) parts.push(`${swell.heightM.toFixed(1)} m`);
  if (swell?.periodS !== undefined) parts.push(`${Math.round(swell.periodS)} s`);
  if (swell?.directionDeg !== undefined) parts.push(`from ${compassPoint(swell.directionDeg)}`);
  return parts.length === 0 ? 'Not available' : parts.join(' · ');
}

/** For example "Tue 15:00. Waves 0.5 m, 3 s, from SE. Energy 1 kJ. Wind 19 km/h from WSW." */
export function hourSpokenLabel(hour: WaveHour, timezone: string): string {
  const when = `${formatDayName(hour.time, timezone)} ${formatHour(hour.time, timezone)}`;
  const { conditions } = hour;
  if (conditions === undefined) return `${when}. Forecast unavailable.`;
  const waves = `Waves ${conditions.waveHeightM.toFixed(1)} m, ${Math.round(conditions.wavePeriodS)} s, from ${compassPoint(conditions.waveDirectionDeg)}`;
  const wind = `Wind ${Math.round(conditions.windSpeedKmh)} km/h from ${compassPoint(conditions.windDirectionDeg)}, ${WIND_STATE_LABEL[conditions.windState]}`;
  return `${when}. ${waves}. Energy ${energyText(conditions)} kJ. ${wind}.`;
}

/** The short line above the strip, for example "Tue 15:00 · 0.5 m · 3 s · from SE · gusts 29 km/h". */
export function hourHeadline(hour: WaveHour, timezone: string): string {
  const when = `${formatDayName(hour.time, timezone)} ${formatHour(hour.time, timezone)}`;
  const { conditions } = hour;
  if (conditions === undefined) return `${when} · Forecast unavailable`;
  return [
    when,
    `${conditions.waveHeightM.toFixed(1)} m`,
    `${Math.round(conditions.wavePeriodS)} s`,
    `from ${compassPoint(conditions.waveDirectionDeg)}`,
    `gusts ${Math.round(conditions.windGustKmh)} km/h`,
  ].join(' · ');
}

export const ENERGY_NOTE = 'Energy is a deep-water estimate, not a beach reading.';

function levelText(levelM: number): string {
  const text = levelM.toFixed(1);
  return `${text === '-0.0' ? '0.0' : text} m`;
}

/** For example "Tide about 1.2 m, rising". Undefined where the predictions do not reach. */
export function tideText(curve: TideCurve | undefined, timeMs: number): string | undefined {
  if (curve === undefined) return undefined;
  const levelM = tideLevelAt(curve, timeMs);
  if (levelM === undefined) return undefined;
  const trend = tideTrendAt(curve, timeMs);
  return `Tide about ${levelText(levelM)}${trend === undefined ? '' : `, ${trend}`}`;
}

/** The words at a high or low water, for example "18:04" over "1.6 m". */
export function tideMarkWords(mark: TideMark, timezone: string): { clock: string; height: string } {
  return { clock: formatHour(mark.time, timezone), height: levelText(mark.heightM) };
}

export const TIDE_NOTE =
  'Tide is drawn between predicted high and low water. Heights are relative to OD Malin.';
