/**
 * One looping movement, described as data. The website turns it into CSS
 * keyframes and the app hands it to its animation library, so a movement is
 * written once and both draw it off the main thread.
 */
export interface MotionFrame {
  /** Position in the loop, 0 to 1. */
  at: number;
  /** Offsets in the drawing's own units. */
  translateX: number;
  translateY: number;
  opacity: number;
}

export interface MotionSpec {
  /** Safe to use as a CSS identifier. */
  name: string;
  durationMs: number;
  /** Negative starts the loop part-way through, so layers do not pulse together. */
  delayMs: number;
  frames: MotionFrame[];
}

function percent(at: number): string {
  return `${Math.round(at * 1000) / 10}%`;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** `@keyframes` text for a stylesheet. Offsets are in CSS pixels, which SVG reads as user units. */
export function cssKeyframes(spec: MotionSpec): string {
  const steps = spec.frames
    .map(
      (frame) =>
        `${percent(frame.at)}{transform:translate(${round2(frame.translateX)}px,${round2(frame.translateY)}px);opacity:${round2(frame.opacity)}}`
    )
    .join('');
  return `@keyframes ${spec.name}{${steps}}`;
}

/** The `animation` shorthand that plays a spec for ever at a steady rate. */
export function cssAnimation(spec: MotionSpec): string {
  return `${spec.name} ${spec.durationMs}ms linear ${spec.delayMs}ms infinite`;
}

/**
 * A stylesheet that plays each spec on the element with the matching class,
 * and only for people who have not asked for reduced motion.
 */
export function cssMotionSheet(specs: MotionSpec[]): string {
  const rules = specs.map((spec) => `.${spec.name}{animation:${cssAnimation(spec)}}`).join('');
  return `${specs.map(cssKeyframes).join('')}@media (prefers-reduced-motion: no-preference){${rules}}`;
}

export interface StyleKeyframe {
  transform: [{ translateX: number }, { translateY: number }];
  opacity: number;
}

/**
 * Keyframes as style objects, keyed by percentage, for animation libraries
 * that take CSS-like keyframes as data. `scale` turns drawing units into
 * screen points.
 */
export function styleKeyframes(spec: MotionSpec, scale = 1): Record<string, StyleKeyframe> {
  const keyframes: Record<string, StyleKeyframe> = {};
  for (const frame of spec.frames) {
    keyframes[percent(frame.at)] = {
      transform: [
        { translateX: round2(frame.translateX * scale) },
        { translateY: round2(frame.translateY * scale) },
      ],
      opacity: round2(frame.opacity),
    };
  }
  return keyframes;
}

export interface StyleAnimation {
  animationName: Record<string, StyleKeyframe>;
  animationDuration: `${number}ms`;
  animationDelay: `${number}ms`;
  animationIterationCount: 'infinite';
  animationTimingFunction: 'linear';
}

/** The style that plays a spec for ever at a steady rate in the app. */
export function styleAnimation(spec: MotionSpec, scale = 1): StyleAnimation {
  return {
    animationName: styleKeyframes(spec, scale),
    animationDuration: `${spec.durationMs}ms`,
    animationDelay: `${spec.delayMs}ms`,
    animationIterationCount: 'infinite',
    animationTimingFunction: 'linear',
  };
}
