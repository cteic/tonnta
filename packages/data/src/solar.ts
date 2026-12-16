import { moonAltitude, moonPhase } from './lunar';
import type { MoonPhase } from './lunar';

/**
 * Solar palette engine — Éirí's sky is computed, not fixed.
 *
 * Sun altitude comes from the standard NOAA solar-position approximation
 * (declination + equation of time → hour angle → altitude), accurate to a
 * fraction of a degree: plenty for painting light. Everything downstream is
 * a pure mapping from (altitude, rising) to a scene, so two people opening
 * the app at the same minute in Donabate see the same sky as the window.
 */

export type SkyPhase = 'night' | 'predawn' | 'sunrise' | 'day' | 'sunset' | 'dusk';

export interface SolarScene {
  phase: SkyPhase;
  altitudeDeg: number;
  rising: boolean;
  /** CSS stops for the sky above the horizon, top → horizon. */
  skyStops: string[];
  /** Water base below the horizon. */
  water: string;
  /** Verdict + copy colours guaranteed legible on this sky. */
  text: string;
  textMuted: string;
  /** Horizon glow strength 0–1. */
  glow: number;
  disc: 'sun' | 'moon';
  /** Disc height above the horizon, 0 (on it) – 1 (high). */
  discAltitude01: number;
  moonElevation: number;
  /** The moon's phase at this instant, seen from this latitude, for drawing the night disc. */
  moon: MoonPhase;
}

const RAD = Math.PI / 180;

interface SunPosition {
  altitudeDeg: number;
  rising: boolean;
}

/** NOAA approximation; date interpreted at its own UTC instant. */
export function sunPosition(date: Date, latitude: number, longitude: number): SunPosition {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((date.getTime() - start) / 86400000);
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;

  const gamma = ((2 * Math.PI) / 365) * (dayOfYear + (hour - 12) / 24);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const timeOffset = eqTime + 4 * longitude;
  const trueSolarMinutes = hour * 60 + timeOffset;
  const hourAngleDeg = trueSolarMinutes / 4 - 180;

  const cosZenith =
    Math.sin(latitude * RAD) * Math.sin(decl) +
    Math.cos(latitude * RAD) * Math.cos(decl) * Math.cos(hourAngleDeg * RAD);
  const clamped = Math.min(1, Math.max(-1, cosZenith));
  const altitudeDeg = 90 - Math.acos(clamped) / RAD;

  return { altitudeDeg, rising: hourAngleDeg < 0 };
}

function classify(altitudeDeg: number, rising: boolean): SkyPhase {
  if (altitudeDeg < -12) return 'night';
  if (altitudeDeg < 0) return rising ? 'predawn' : 'dusk';
  if (altitudeDeg < 10) return rising ? 'sunrise' : 'sunset';
  return 'day';
}

const SCENES: Record<
  SkyPhase,
  Omit<SolarScene, 'phase' | 'altitudeDeg' | 'rising' | 'discAltitude01' | 'moonElevation' | 'moon'>
> = {
  night: {
    skyStops: ['#080D1A', '#0E1428', '#131F2A'],
    water: '#0A1A20',
    text: '#EDEDE2',
    textMuted: 'rgba(214, 224, 219, 0.75)',
    glow: 0.08,
    disc: 'moon',
  },
  predawn: {
    skyStops: ['#10142E', '#1D2440', '#4C3A52', '#7A4A44'],
    water: '#10262E',
    text: '#F5EFE3',
    textMuted: 'rgba(233, 226, 210, 0.8)',
    glow: 0.35,
    disc: 'moon',
  },
  sunrise: {
    skyStops: ['#1D2440', '#4C3A52', '#C47A3A', '#E8A33D'],
    water: '#12333A',
    text: '#FFF6E6',
    textMuted: '#FFF6E6',
    glow: 1,
    disc: 'sun',
  },
  day: {
    skyStops: ['#88A3AE', '#9CB7BD', '#BDCFCE'],
    water: '#2E5561',
    text: '#0F2229',
    textMuted: '#0F2229',
    glow: 0.15,
    disc: 'sun',
  },
  sunset: {
    skyStops: ['#28304E', '#6D4250', '#C4553B', '#E08A4A'],
    water: '#1C3F42',
    text: '#FFF2E2',
    textMuted: '#FFF2E2',
    glow: 0.9,
    disc: 'sun',
  },
  dusk: {
    skyStops: ['#131A36', '#232A4A', '#41374E', '#5E4444'],
    water: '#122A31',
    text: '#F0EBDF',
    textMuted: 'rgba(226, 220, 206, 0.78)',
    glow: 0.3,
    disc: 'moon',
  },
};

export function solarScene(date: Date, latitude: number, longitude: number): SolarScene {
  const { altitudeDeg, rising } = sunPosition(date, latitude, longitude);
  const phase = classify(altitudeDeg, rising);
  const base = SCENES[phase];
  const moonElevation = base.disc === 'moon' ? moonAltitude(date, latitude, longitude) : 0;
  const elevation = base.disc === 'moon' ? moonElevation : altitudeDeg;
  const discAltitude01 = Math.min(1, Math.max(0, elevation / 45));
  const moon = moonPhase(date, latitude);
  return { phase, altitudeDeg, rising, discAltitude01, moonElevation, moon, ...base };
}

export interface SkyStop {
  colour: string;
  /** 0 at the top of the sky, 1 on the horizon. */
  offset: number;
}

/**
 * The sky alone, top to horizon: the scene's stops spread evenly over a block
 * that ends at the horizon. The water below is the scene's flat colour. Each
 * app turns these into its own gradient: CSS on the web, SVG on native.
 */
export function skyAboveHorizon(scene: SolarScene): SkyStop[] {
  const stops = scene.skyStops;
  const step = 1 / Math.max(1, stops.length - 1);
  return stops.map((colour, index) => ({
    colour,
    offset: Math.round(index * step * 100) / 100,
  }));
}

/**
 * How far the disc's lower edge sits above the horizon, in pixels. A sun on
 * the horizon sits 6px up; the highest sun sits 156px up.
 */
export function discLiftPx(scene: SolarScene): number {
  if (scene.disc === 'moon')
    return Math.round(Math.max(-54, Math.min(64, scene.moonElevation * 2 - 15)));
  return Math.round(6 + scene.discAltitude01 * 54);
}

/** How wide the disc is drawn: the sun is larger than the moon. */
export const DISC_DIAMETER_PX = { sun: 46, moon: 30 } as const;

/**
 * How far the disc's upper edge sits above the horizon, in pixels. Words
 * above the horizon need at least this much room under them, or the disc
 * draws over them.
 */
export function discTopPx(scene: SolarScene): number {
  return discLiftPx(scene) + DISC_DIAMETER_PX[scene.disc];
}

/** How tall the night horizon fade is: it covers whatever sits this low. */
export const HORIZON_FADE_PX = 24;

/** True when the scene draws its moon clear of the horizon fade, where it can be seen. */
export function moonDrawn(scene: SolarScene): boolean {
  return scene.disc === 'moon' && discTopPx(scene) > HORIZON_FADE_PX;
}

export function skyTextBackdrop(scene: SolarScene, veiled: boolean) {
  if (scene.phase === 'day') return { colour: '#D5E6E6', opacity: veiled ? 0.36 : 0 };
  if (scene.phase === 'sunrise' || scene.phase === 'sunset')
    return { colour: '#21192C', opacity: veiled ? 0.65 : 0.43 };
  return { colour: '#091528', opacity: veiled ? 0.48 : 0.1 };
}
