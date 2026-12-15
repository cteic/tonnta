import { compassPoint, estimateWaveEnergyKj, formatDayName, formatHour } from '@tonnta/data';
import type { HourlyConditions, SwellComponent } from '@tonnta/types';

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
  energy: string;
  wind: string;
  /** Degrees to turn an upward arrow so it points where the wind blows. */
  windArrowDeg?: number;
}

/** The few words under each wave. */
export function hourColumnWords(hour: WaveHour, timezone: string): HourColumnWords {
  const { conditions } = hour;
  const clock = formatHour(hour.time, timezone);
  if (conditions === undefined) return { clock, height: NONE, energy: NONE, wind: NONE };
  return {
    clock,
    height: conditions.waveHeightM.toFixed(1),
    energy: energyText(conditions),
    wind: String(Math.round(conditions.windSpeedKmh)),
    windArrowDeg: (conditions.windDirectionDeg + 180) % 360,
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

/** For example "Tue 15:00. Waves 0.5 m, 3 s. About 1 kJ. Wind 19 km/h from WSW." */
export function hourSpokenLabel(hour: WaveHour, timezone: string): string {
  const when = `${formatDayName(hour.time, timezone)} ${formatHour(hour.time, timezone)}`;
  const { conditions } = hour;
  if (conditions === undefined) return `${when}. Forecast unavailable.`;
  const waves = `Waves ${conditions.waveHeightM.toFixed(1)} m, ${Math.round(conditions.wavePeriodS)} s`;
  const wind = `Wind ${Math.round(conditions.windSpeedKmh)} km/h from ${compassPoint(conditions.windDirectionDeg)}`;
  return `${when}. ${waves}. Energy ${energyText(conditions)} kJ. ${wind}.`;
}

/** The short line above the strip, for example "Tue 15:00 · 0.5 m · 3 s · gusts 29 km/h". */
export function hourHeadline(hour: WaveHour, timezone: string): string {
  const when = `${formatDayName(hour.time, timezone)} ${formatHour(hour.time, timezone)}`;
  const { conditions } = hour;
  if (conditions === undefined) return `${when} · Forecast unavailable`;
  return [
    when,
    `${conditions.waveHeightM.toFixed(1)} m`,
    `${Math.round(conditions.wavePeriodS)} s`,
    `gusts ${Math.round(conditions.windGustKmh)} km/h`,
  ].join(' · ');
}

export const ENERGY_NOTE = 'Energy is a deep-water estimate, not a beach reading.';
