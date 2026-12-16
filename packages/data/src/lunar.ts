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

/** How each phase reads after "Tonight's moon is". */
const PHASE_WORDS: Record<MoonPhaseName, string> = {
  new: 'new',
  'waxing crescent': 'a waxing crescent',
  'first quarter': 'at first quarter',
  'waxing gibbous': 'waxing gibbous',
  full: 'full',
  'waning gibbous': 'waning gibbous',
  'last quarter': 'at last quarter',
  'waning crescent': 'a waning crescent',
};

/**
 * The words beside the drawn moon. The sky draws the moon whenever the sun is
 * down, whether or not the real moon has risen, so the words name it as
 * tonight's phase rather than the moon in the sky now.
 */
export function moonPhaseLabel(moon: MoonPhase): string {
  return `Tonight's moon is ${PHASE_WORDS[moon.name]}.`;
}

/** Below this lit fraction the face is drawn dark, and above `1 -` it is drawn full. */
const EDGE = 0.01;

/** The lit part of a moon of radius `r`, as geometry rather than drawing commands. */
export type MoonLitShape =
  | { kind: 'dark' }
  | { kind: 'full' }
  | {
      kind: 'partial';
      litSide: 'left' | 'right';
      /** Half-width of the line between light and shadow, from 0 at a quarter to `r`. */
      terminatorRx: number;
      /** True past a quarter, when the terminator bulges into the dark side. */
      gibbous: boolean;
    };

export function moonLitShape(r: number, phase: MoonPhase): MoonLitShape {
  if (phase.illumination < EDGE) return { kind: 'dark' };
  if (phase.illumination > 1 - EDGE) return { kind: 'full' };
  return {
    kind: 'partial',
    litSide: phase.litSide,
    terminatorRx: Math.abs(1 - 2 * phase.illumination) * r,
    gibbous: phase.illumination > 0.5,
  };
}

/** The fraction of the face a shape covers: half the disc plus or minus half an ellipse. */
export function moonLitFraction(shape: MoonLitShape, r: number): number {
  if (shape.kind === 'dark') return 0;
  if (shape.kind === 'full') return 1;
  const half = shape.terminatorRx / r / 2;
  return shape.gibbous ? 0.5 + half : 0.5 - half;
}

/**
 * An SVG path for the lit part of a moon of radius `r` centred on (`cx`, `cy`).
 * It follows the outer edge on the lit side, then the curved line between
 * light and shadow, which is half an ellipse. Empty at new moon.
 */
export function moonLitPath(cx: number, cy: number, r: number, phase: MoonPhase): string {
  const shape = moonLitShape(r, phase);
  if (shape.kind === 'dark') {
    return '';
  }
  const top = `${String(cx)} ${String(cy - r)}`;
  const bottom = `${String(cx)} ${String(cy + r)}`;
  if (shape.kind === 'full') {
    return `M ${top} A ${String(r)} ${String(r)} 0 1 1 ${bottom} A ${String(r)} ${String(r)} 0 1 1 ${top} Z`;
  }
  const lightOnRight = shape.litSide === 'right';
  const outerSweep = lightOnRight ? 1 : 0;
  const innerSweep = lightOnRight === shape.gibbous ? 1 : 0;
  return `M ${top} A ${String(r)} ${String(r)} 0 0 ${String(outerSweep)} ${bottom} A ${shape.terminatorRx.toFixed(2)} ${String(r)} 0 0 ${String(innerSweep)} ${top} Z`;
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

/** The craters placed on a moon of radius `r` centred on (`cx`, `cy`). */
export function moonCraterCircles(
  cx: number,
  cy: number,
  r: number
): { cx: number; cy: number; r: number }[] {
  return MOON_CRATERS.map((crater) => ({
    cx: cx + crater.x * r,
    cy: cy + crater.y * r,
    r: crater.r * r,
  }));
}

export function moonAltitude(date: Date, latitude: number, longitude: number): number {
  const days = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / DAY_MS;
  const rad = Math.PI / 180;
  const anomaly = (134.963 + 13.064993 * days) * rad;
  const lon = (218.316 + 13.176396 * days + 6.289 * Math.sin(anomaly)) * rad;
  const lat = 5.128 * rad * Math.sin((93.272 + 13.22935 * days) * rad);
  const tilt = 23.4393 * rad;
  const x = Math.cos(lat) * Math.cos(lon);
  const y = Math.cos(lat) * Math.sin(lon);
  const z = Math.sin(lat);
  const east = y * Math.cos(tilt) - z * Math.sin(tilt);
  const north = y * Math.sin(tilt) + z * Math.cos(tilt);
  const sidereal = (280.46 + days * 360.9856474 + longitude) * rad;
  const projected = x * Math.cos(sidereal) + east * Math.sin(sidereal);
  const vertical = projected * Math.cos(latitude * rad) + north * Math.sin(latitude * rad);
  return Math.asin(Math.max(-1, Math.min(1, vertical))) / rad;
}
