import type { CoastCrest } from '@tonnta/swell-map';

import { styleAnimation } from './motion';
import type { MotionSpec, StyleAnimation } from './motion';

/**
 * Crests that travel the same way and pulse together, drawn as one shape.
 * A map has a few hundred crests but only a few dozen layers, so a screen
 * animates dozens of things, not hundreds.
 */
export interface CrestLayer {
  key: string;
  /** One SVG path for every crest in the layer, in map units. */
  path: string;
  crestCount: number;
  motion: MotionSpec;
}

export interface CrestLayerOptions {
  /** Crests within this many degrees of travel share a layer. */
  directionStepDeg?: number;
  /** How many groups pulse out of step with each other. */
  phases?: number;
}

const RADIANS = Math.PI / 180;
/** Map units a crest drifts back from, and on to, its resting place. */
const DRIFT_BEHIND = 6;
const DRIFT_AHEAD = 8;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** A crescent across the direction of travel, bulging the way the swell goes. */
export function crestPath(crest: CoastCrest): string {
  const bearing = crest.towardsDeg * RADIANS;
  const cos = Math.cos(bearing);
  const sin = Math.sin(bearing);
  function place(x: number, y: number): string {
    return `${round1(crest.x + x * cos - y * sin)} ${round1(crest.y + x * sin + y * cos)}`;
  }
  const half = crest.length / 2;
  return `M${place(-half, 0)}Q${place(0, -crest.length * 0.3)} ${place(half, 0)}Q${place(0, -crest.length * 0.14)} ${place(-half, 0)}z`;
}

/** Groups crests into layers by direction of travel and by pulse. */
export function crestLayers(
  crests: CoastCrest[],
  { directionStepDeg = 30, phases = 3 }: CrestLayerOptions = {}
): CrestLayer[] {
  const groups = new Map<string, { bucket: number; phase: number; crests: CoastCrest[] }>();
  const buckets = Math.round(360 / directionStepDeg);
  crests.forEach((crest, index) => {
    const bucket = Math.round(crest.towardsDeg / directionStepDeg) % buckets;
    const phase = (index * 7 + Math.floor(crest.y / 20)) % phases;
    const key = `${bucket}-${phase}`;
    const group = groups.get(key) ?? { bucket, phase, crests: [] };
    group.crests.push(crest);
    groups.set(key, group);
  });
  return [...groups.entries()].map(([key, group]) => {
    const towards = group.bucket * directionStepDeg * RADIANS;
    const east = Math.sin(towards);
    const south = -Math.cos(towards);
    const period =
      group.crests.reduce((sum, crest) => sum + crest.periodS, 0) / group.crests.length;
    const height =
      group.crests.reduce((sum, crest) => sum + crest.heightM, 0) / group.crests.length;
    const peak = Math.min(0.85, 0.35 + height * 0.14);
    const durationMs = Math.round(3500 + period * 280);
    function frame(at: number, opacity: number) {
      const along = -DRIFT_BEHIND + (DRIFT_BEHIND + DRIFT_AHEAD) * at;
      return { at, translateX: east * along, translateY: south * along, opacity };
    }
    return {
      key,
      path: group.crests.map(crestPath).join(''),
      crestCount: group.crests.length,
      motion: {
        name: `swell-crest-${key}`,
        durationMs,
        delayMs: -Math.round((group.phase / phases) * durationMs + group.bucket * 137),
        frames: [frame(0, 0), frame(0.25, peak), frame(0.7, peak), frame(1, 0)],
      },
    };
  });
}

/** The opacity a layer rests at when nothing moves. */
export function restingOpacity(layer: CrestLayer): number {
  return layer.motion.frames[1]?.opacity ?? 0.5;
}

/**
 * How the app styles one crest layer: the looping movement once the map has a
 * size, or a steady opacity when motion is turned down or the size is unknown.
 */
export function crestLayerStyle(
  layer: CrestLayer,
  scale: number,
  still: boolean
): StyleAnimation | { opacity: number } {
  if (still || scale <= 0) return { opacity: restingOpacity(layer) };
  return styleAnimation(layer.motion, scale);
}
