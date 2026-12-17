import type { HourlyConditions } from '@tonnta/types';

/** A curling wave in a 1 by 1 box, standing on the bottom edge. Scale it to size. */
export const CREST_PATH =
  'M0 1C.2 .88 .22 .34 .49 .12C.58 .045 .69 0 .76 0C.89 0 .97 .09 1 .23C.9 .14 .84 .16 .79 .25C.7 .43 .77 .61 .91 .73L1 1Z';

/** The foam along the lip of the same wave. */
export const FOAM_PATH =
  'M.49 .12C.58 .045 .69 0 .76 0C.89 0 .97 .09 1 .23C.9 .14 .84 .16 .79 .25C.8 .1 .68 .06 .49 .12Z';

export type CrestTone = 'primary' | 'secondary' | 'combined';

export interface Crest {
  tone: CrestTone;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CrestBox {
  width: number;
  height: number;
}

function crest(
  tone: CrestTone,
  heightM: number | undefined,
  scaleM: number,
  box: CrestBox,
  left: number,
  share: number
): Crest[] {
  if (heightM === undefined || heightM <= 0) return [];
  const tall = Math.min(1, heightM / scaleM);
  const height = tall * box.height;
  // A small wave is narrower too, so it still reads as a wave and not a flat line.
  const width = share * box.width * (0.45 + 0.55 * Math.sqrt(tall));
  return [{ tone, x: left * box.width, y: box.height - height, width, height }];
}

/**
 * The waves to draw for one hour, back to front. Each is as tall as its height
 * in metres on the shared axis. Without separate swells, one wave stands for
 * the combined sea.
 */
export function crestsFor(
  conditions: HourlyConditions | undefined,
  scaleM: number,
  box: CrestBox
): Crest[] {
  if (conditions === undefined) return [];
  const { primarySwell, secondarySwell, waveHeightM } = conditions;
  if (primarySwell?.heightM === undefined && secondarySwell?.heightM === undefined) {
    return crest('combined', waveHeightM, scaleM, box, 0.12, 0.76);
  }
  return [
    ...crest('primary', primarySwell?.heightM, scaleM, box, 0.04, 0.72),
    ...crest('secondary', secondarySwell?.heightM, scaleM, box, 0.48, 0.48),
  ];
}
