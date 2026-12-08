import type {
  Board,
  HourlyConditions,
  Spot,
  VerdictResult,
  VerdictThresholds,
  WindState,
} from '@tonnta/types';

import { hasValidSurfInputs } from './guards';
import { compassPoint } from './surf-facts';
import { isThunderstorm, THUNDERSTORM_REASON } from './weather';

/**
 * The verdict engine — Tonnta's whole point in ~100 lines.
 *
 * Regional modeled sea conditions are not a measurement of breaking surf.
 * Donabate adds a provisional short-period uncertainty gate to the launch
 * height/wind rules. It is not a locally calibrated prediction model.
 */

export type { VerdictThresholds };

/** Save with exact forecast snapshots; bump whenever surf assessment rules change. */
export const SURF_VERDICT_ENGINE_VERSION = 'donabate-wave-angle-gust-v2';

export const DEFAULT_THRESHOLDS: VerdictThresholds = {
  flatBelowM: 0.3,
  goFromM: 0.4,
  maxWindKmh: 25,
  maxWindOffshoreKmh: 30,
  blownOnshoreKmh: 35,
};

const GLASSY_BELOW_KMH = 8;

/** The reason given for a spot that shows facts only. */
export const FACTS_ONLY_REASON = 'No rating for this spot. Read the facts and check locally.';

/**
 * Waves arriving from more than this angle off the beach's facing run along the
 * shore or away from it, so modeled height says little about breaking surf.
 */
export const MAX_WAVE_ANGLE_DEG = 90;

/** Gusts above this make a sea messy even when the mean wind is under the cap (km/h). */
export const MAX_GUST_KMH = 45;

/** Smallest angle between two compass bearings, 0–180. */
function angleBetween(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/**
 * Classify wind relative to the beach. Wind direction is where the wind
 * comes FROM; offshore means it comes from behind the beach (facing + 180).
 */
export function classifyWind(
  windDirectionDeg: number,
  windSpeedKmh: number,
  spot: Spot
): WindState {
  if (windSpeedKmh < GLASSY_BELOW_KMH) {
    return 'glassy';
  }
  const offshoreFrom = (spot.facing + 180) % 360;
  const delta = angleBetween(windDirectionDeg, offshoreFrom);
  if (delta <= 45) return 'offshore';
  if (delta <= 80) return 'cross-off';
  if (delta <= 100) return 'cross';
  if (delta <= 135) return 'cross-on';
  return 'onshore';
}

function isOff(state: WindState): boolean {
  return state === 'offshore' || state === 'cross-off' || state === 'glassy';
}

function isOn(state: WindState): boolean {
  return state === 'onshore' || state === 'cross-on';
}

function pickBoard(hour: HourlyConditions): Board | undefined {
  const { waveHeightM, wavePeriodS, windSpeedKmh } = hour;
  if (waveHeightM >= 0.5 && waveHeightM <= 1.2 && wavePeriodS >= 5 && windSpeedKmh <= 20) {
    return 'longboard';
  }
  if (waveHeightM >= 0.4) {
    return 'foamie';
  }
  if (windSpeedKmh <= 15) {
    return 'sup';
  }
  return undefined;
}

function formatWave(heightM: number): string {
  return `${heightM.toFixed(1)}m`;
}

/** Effective thresholds for a spot — its own tuning, else the defaults. */
export function spotThresholds(spot: Spot): VerdictThresholds {
  return spot.thresholds ?? DEFAULT_THRESHOLDS;
}

export function assessHour(
  hour: HourlyConditions,
  spot: Spot,
  thresholds?: VerdictThresholds
): VerdictResult {
  if (isThunderstorm(hour)) {
    return { verdict: 'blown', reason: THUNDERSTORM_REASON };
  }
  // The source drops invalid hours. Defend callers using retained or custom data too,
  // without claiming that missing/invalid observations mean a flat sea.
  if (!hasValidSurfInputs(hour)) {
    return {
      verdict: 'maybe',
      reason: 'Forecast data is invalid; breaking surf is unconfirmed. Check locally.',
    };
  }
  if (spot.factsOnly === true) {
    return { verdict: 'unrated', reason: FACTS_ONLY_REASON };
  }
  const resolved = thresholds ?? spotThresholds(spot);
  const windState = classifyWind(hour.windDirectionDeg, hour.windSpeedKmh, spot);
  const { waveHeightM, windSpeedKmh } = hour;

  if (isOn(windState) && windSpeedKmh > resolved.blownOnshoreKmh) {
    return {
      verdict: 'blown',
      reason: `Onshore ${Math.round(windSpeedKmh)}km/h has it blown out — save it for another day.`,
    };
  }

  if (waveHeightM < resolved.flatBelowM) {
    const board = pickBoard(hour);
    if (board === 'sup' && windState === 'glassy') {
      return {
        verdict: 'flat',
        board,
        reason: 'Flat and glassy — no surf, but a lovely SUP.',
      };
    }
    return {
      verdict: 'flat',
      reason: `Under ${formatWave(resolved.flatBelowM)} — nothing to ride today.`,
    };
  }

  const windCap = isOff(windState) ? resolved.maxWindOffshoreKmh : resolved.maxWindKmh;
  const rideable = waveHeightM >= resolved.goFromM;

  if (rideable && windSpeedKmh <= windCap) {
    if (angleBetween(hour.waveDirectionDeg, spot.facing) > MAX_WAVE_ANGLE_DEG) {
      return {
        verdict: 'maybe',
        reason: `${formatWave(waveHeightM)} from the ${compassPoint(hour.waveDirectionDeg)} runs along the shore, not into the beach. Breaking surf is unconfirmed.`,
      };
    }
    if (hour.windGustKmh > MAX_GUST_KMH) {
      return {
        verdict: 'maybe',
        reason: `${formatWave(waveHeightM)} showing but gusting ${Math.round(hour.windGustKmh)}km/h. Could be messy.`,
      };
    }
    if (resolved.minGoPeriodS !== undefined && hour.wavePeriodS < resolved.minGoPeriodS) {
      return {
        verdict: 'maybe',
        reason: 'Short-period sea; breaking surf is unconfirmed. Check locally.',
      };
    }
    const board = pickBoard(hour);
    const windWord = isOff(windState) ? 'clean' : 'manageable';
    const result: VerdictResult = {
      verdict: 'go',
      reason: `${formatWave(waveHeightM)} at ${Math.round(hour.wavePeriodS)}s and the wind is ${windWord} — worth going down.`,
    };
    if (board !== undefined) {
      result.board = board;
    }
    return result;
  }

  if (rideable) {
    const result: VerdictResult = {
      verdict: 'maybe',
      reason: `${formatWave(waveHeightM)} showing but ${Math.round(windSpeedKmh)}km/h ${windState} wind — could be messy.`,
    };
    const board = pickBoard(hour);
    if (board !== undefined) {
      result.board = board;
    }
    return result;
  }

  return {
    verdict: 'maybe',
    reason: `${formatWave(waveHeightM)} — borderline; take the foamie if you're passing anyway.`,
  };
}
