import type { SkyPhase } from '@tonnta/data';

/**
 * Star positions as fractions of the sky. They sit only where there are no
 * words: a band above the eyebrow, and low down either side of the moon. A
 * star next to text reads as punctuation.
 */
const STARS = [
  { x: 0.08, y: 0.035, size: 2, periodMs: 3400, delayMs: 0 },
  { x: 0.31, y: 0.06, size: 1.5, periodMs: 4200, delayMs: 900 },
  { x: 0.52, y: 0.025, size: 2.5, periodMs: 3000, delayMs: 400 },
  { x: 0.74, y: 0.07, size: 1.5, periodMs: 3800, delayMs: 1500 },
  { x: 0.93, y: 0.04, size: 2, periodMs: 4600, delayMs: 200 },
  { x: 0.1, y: 0.8, size: 1.5, periodMs: 5000, delayMs: 700 },
  { x: 0.24, y: 0.88, size: 2, periodMs: 3600, delayMs: 1100 },
  { x: 0.78, y: 0.84, size: 2, periodMs: 4400, delayMs: 1800 },
  { x: 0.9, y: 0.76, size: 1.5, periodMs: 3900, delayMs: 1300 },
] as const;

/** How many stars show at dusk and before dawn, when the sky is not fully dark. */
const TWILIGHT_STARS = 4;

export interface PlacedStar {
  key: string;
  left: number;
  top: number;
  size: number;
  periodMs: number;
  delayMs: number;
  /** The brightest opacity the star reaches. */
  peak: number;
}

/** Stars placed on a sky of this size. Fewer and dimmer outside full night. */
export function placeStars(phase: SkyPhase, width: number, height: number): PlacedStar[] {
  const isNight = phase === 'night';
  const stars = isNight ? STARS : STARS.slice(0, TWILIGHT_STARS);
  const peak = isNight ? 0.9 : 0.5;
  return stars.map((star) => ({
    key: `${String(star.x)}-${String(star.y)}`,
    left: star.x * width,
    top: star.y * height,
    size: star.size,
    periodMs: star.periodMs,
    delayMs: star.delayMs,
    peak,
  }));
}

export interface TwinkleLevels {
  /** Opacity while still, when motion is reduced. */
  rest: number;
  bright: number;
  dim: number;
}

/** The opacities a star moves between, from its peak. */
export function twinkleLevels(peak: number): TwinkleLevels {
  return { rest: peak * 0.6, bright: peak, dim: peak * 0.25 };
}
