import type { HourlyConditions } from '@tonnta/types';

/**
 * The living sea: three drifting sine bands whose amplitude, wavelength and
 * speed come from the real conditions. Glassy days barely move, clean swell
 * rolls in long ordered bands, onshore mess is short and fast. The web and
 * the native app draw the same bands from these numbers.
 */

export interface SeaBand {
  amplitude: number;
  wavelength: number;
  /** Seconds for one drift across half the band's width. */
  durationS: number;
  opacity: number;
  offsetY: number;
}

/** Height of the box the band paths are drawn in. */
export const SEA_BAND_HEIGHT = 220;

/** Width of one drift; each path is drawn twice this wide. */
export const SEA_BAND_DRIFT = 1440;

export function seaBands(hour: HourlyConditions | undefined): SeaBand[] {
  const wave = hour?.waveHeightM ?? 0.2;
  const windState = hour?.windState ?? 'glassy';
  const messy = windState === 'onshore' || windState === 'cross-on';
  const glassy = windState === 'glassy';

  // 0.1m ripple → ~3px band; 1.2m swell → ~26px
  const amplitude = Math.max(3, Math.min(26, wave * 22));
  // Messy sea = short chop; clean = long ordered lines
  const wavelength = messy ? 90 : 220;
  // Fast drift when windy, near-still when glassy
  let baseDuration = 24;
  if (glassy) baseDuration = 46;
  if (messy) baseDuration = 12;

  return [
    {
      amplitude: amplitude * 0.55,
      wavelength: wavelength * 1.35,
      durationS: baseDuration * 1.6,
      opacity: 0.28,
      offsetY: 6,
    },
    { amplitude: amplitude * 0.8, wavelength, durationS: baseDuration, opacity: 0.45, offsetY: 26 },
    {
      amplitude,
      wavelength: wavelength * 0.75,
      durationS: baseDuration * 0.7,
      opacity: 0.85,
      offsetY: 48,
    },
  ];
}

/** SVG path for one band, filled down to the bottom of the box. */
export function seaBandPath(band: SeaBand, width: number): string {
  const baseY = 80 + band.offsetY;
  const half = band.wavelength / 2;
  let d = `M0 ${baseY}`;
  for (let x = 0; x < width; x += band.wavelength) {
    d += ` q ${half / 2} ${-band.amplitude * 2} ${half} 0 q ${half / 2} ${band.amplitude * 2} ${half} 0`;
  }
  d += ` V ${SEA_BAND_HEIGHT} H 0 Z`;
  return d;
}

/** How thick a crest highlight is at its middle, in band-box units. */
const CREST_THICKNESS = 3.2;

/**
 * Foam along each crest of a band: one tapered sliver per wavelength, drawn
 * on the band's own curve so it rides the wave as the band drifts.
 */
export function seaCrestPath(band: SeaBand, width: number): string {
  const baseY = 80 + band.offsetY;
  const half = band.wavelength / 2;
  const steps = 6;
  let d = '';
  for (let x = 0; x < width; x += band.wavelength) {
    const upper: string[] = [];
    const lower: string[] = [];
    for (let step = 0; step <= steps; step += 1) {
      const along = step / steps;
      const t = 0.2 + along * 0.5;
      const px = Math.round((x + half * t) * 10) / 10;
      const py = baseY - 4 * band.amplitude * t * (1 - t);
      const thick = CREST_THICKNESS * Math.sin(Math.PI * along);
      upper.push(`${px} ${Math.round(py * 10) / 10}`);
      lower.unshift(`${px} ${Math.round((py + thick) * 10) / 10}`);
    }
    d += `M${upper.join(' L')} L${lower.join(' L')} Z `;
  }
  return d.trimEnd();
}

/** The foam colour, and how strongly each band from back to front shows it. */
export const SEA_CREST = { colour: '#D7EFE8', opacity: [0, 0.22, 0.5] } as const;

export const COAST_HEIGHT = 140;

export function driftingBands(hour: HourlyConditions | undefined) {
  return seaBands(hour).map((band, index) => {
    const travel = Math.ceil(SEA_BAND_DRIFT / band.wavelength) * band.wavelength;
    return {
      travel,
      path: seaBandPath(band, travel * 2),
      crest: seaCrestPath(band, travel * 2),
      crestOpacity: SEA_CREST.opacity[index] ?? 0,
      durationS: (band.durationS * travel) / SEA_BAND_DRIFT,
      opacity: band.opacity,
      offsetY: band.offsetY,
    };
  });
}

export function buoyMotion(
  hour: Pick<HourlyConditions, 'waveHeightM' | 'wavePeriodS'> | undefined
) {
  const height = hour?.waveHeightM;
  const period = hour?.wavePeriodS;
  if (height === undefined || !Number.isFinite(height) || height <= 0) {
    return { lift: 0, tilt: 0, duration: 0 };
  }
  const lift = Math.min(4, height * 3);
  const duration =
    period !== undefined && Number.isFinite(period) && period > 0
      ? Math.round(Math.max(3, Math.min(18, period)) * 1000)
      : 6000;
  return { lift, tilt: lift * 1.5, duration };
}
