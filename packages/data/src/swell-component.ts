import type { SwellComponent } from '@tonnta/types';

import { asFiniteNumber } from './guards';

/** A swell train from untrusted values, keeping only the fields that can be real. */
export function readSwellComponent(
  height: unknown,
  period: unknown,
  direction: unknown
): SwellComponent | undefined {
  const heightM = asFiniteNumber(height);
  const periodS = asFiniteNumber(period);
  const directionDeg = asFiniteNumber(direction);
  const part: SwellComponent = {};
  if (heightM !== undefined && heightM >= 0) part.heightM = heightM;
  // With no swell there is no period or direction to show.
  if (heightM !== 0) {
    if (periodS !== undefined && periodS > 0) part.periodS = periodS;
    if (directionDeg !== undefined && directionDeg >= 0 && directionDeg <= 360) {
      part.directionDeg = directionDeg;
    }
  }
  return Object.keys(part).length > 0 ? part : undefined;
}
