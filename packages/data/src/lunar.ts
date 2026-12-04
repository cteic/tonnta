/**
 * Moon phase for the night sky. The phase comes from the mean length of the
 * lunar cycle counted from a known new moon. It can be up to about a day out
 * against the true phase, which is close enough to paint the moon but not to
 * plan by.
 */

/** The mean time from one new moon to the next, in days. */
export const SYNODIC_MONTH_DAYS = 29.530588853;

/** A new moon at 2000-01-06 18:14 UTC, the usual starting point for this count. */
const REFERENCE_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);

const DAY_MS = 86_400_000;

export type MoonPhaseName =
  | 'new'
  | 'waxing crescent'
  | 'first quarter'
  | 'waxing gibbous'
  | 'full'
  | 'waning gibbous'
  | 'last quarter'
  | 'waning crescent';

/** Phase names in order, each covering an eighth of the cycle centred on its moment. */
const PHASE_NAMES: readonly MoonPhaseName[] = [
  'new',
  'waxing crescent',
  'first quarter',
  'waxing gibbous',
  'full',
  'waning gibbous',
  'last quarter',
  'waning crescent',
];

export interface MoonPhase {
  /** Days since the last new moon, from 0 up to the length of the cycle. */
  ageDays: number;
  /** The lit fraction of the face, 0 at new moon and 1 at full. */
  illumination: number;
  /** True from new moon to full, while the lit part grows. */
  waxing: boolean;
  name: MoonPhaseName;
  /** The side of the face that is lit, as seen from the given latitude. */
  litSide: 'left' | 'right';
}

/**
 * The moon's phase at `date`. North of the equator a waxing moon is lit on the
 * right; south of it the picture is mirrored, so pass the viewer's latitude.
 */
export function moonPhase(date: Date, latitude = 0): MoonPhase {
  const days = (date.getTime() - REFERENCE_NEW_MOON_MS) / DAY_MS;
  const ageDays = ((days % SYNODIC_MONTH_DAYS) + SYNODIC_MONTH_DAYS) % SYNODIC_MONTH_DAYS;
  const angle = (2 * Math.PI * ageDays) / SYNODIC_MONTH_DAYS;
  const illumination = (1 - Math.cos(angle)) / 2;
  const waxing = ageDays < SYNODIC_MONTH_DAYS / 2;
  const eighth = Math.floor((ageDays / SYNODIC_MONTH_DAYS) * 8 + 0.5) % 8;
  const name = PHASE_NAMES[eighth] ?? 'new';
  const northern = latitude >= 0;
  const litSide = waxing === northern ? 'right' : 'left';
  return { ageDays, illumination, waxing, name, litSide };
}

/** Below this lit fraction the face is drawn dark, and above `1 -` it is drawn full. */
const EDGE = 0.01;

/**
 * An SVG path for the lit part of a moon of radius `r` centred on (`cx`, `cy`).
 * It follows the outer edge on the lit side, then the curved line between
 * light and shadow, which is half an ellipse. Empty at new moon.
 */
export function moonLitPath(cx: number, cy: number, r: number, phase: MoonPhase): string {
  if (phase.illumination < EDGE) {
    return '';
  }
  const top = `${String(cx)} ${String(cy - r)}`;
  const bottom = `${String(cx)} ${String(cy + r)}`;
  if (phase.illumination > 1 - EDGE) {
    return `M ${top} A ${String(r)} ${String(r)} 0 1 1 ${bottom} A ${String(r)} ${String(r)} 0 1 1 ${top} Z`;
  }
  const lightOnRight = phase.litSide === 'right';
  const gibbous = phase.illumination > 0.5;
  const outerSweep = lightOnRight ? 1 : 0;
  const innerSweep = lightOnRight === gibbous ? 1 : 0;
  const rx = Math.abs(1 - 2 * phase.illumination) * r;
  return `M ${top} A ${String(r)} ${String(r)} 0 0 ${String(outerSweep)} ${bottom} A ${rx.toFixed(2)} ${String(r)} 0 0 ${String(innerSweep)} ${top} Z`;
}

export interface MoonCrater {
  /** Offset from the centre, as a fraction of the radius. */
  x: number;
  y: number;
  /** Size, as a fraction of the radius. */
  r: number;
}

/** Where the craters sit on a drawn moon, so the app and the website draw the same face. */
export const MOON_CRATERS: readonly MoonCrater[] = [
  { x: -0.34, y: -0.3, r: 0.2 },
  { x: 0.3, y: 0.12, r: 0.15 },
  { x: -0.06, y: 0.44, r: 0.12 },
  { x: 0.42, y: -0.4, r: 0.09 },
  { x: -0.5, y: 0.2, r: 0.1 },
];
