import { DEFAULT_SPOT_ID, isRecord, SPOTS } from '@tonnta/data';
import type { Spot, ThemeName } from '@tonnta/types';

/** The look the person chose: one of the two themes, or whatever the phone uses. */
export type ThemePreference = ThemeName | 'system';

export interface AppSettings {
  theme: ThemePreference;
  /** The spot the home screen shows. */
  spotId: string;
}

/** Dawn and Donabate stay the defaults, so nobody's app changes until they choose. */
export const DEFAULT_SETTINGS: AppSettings = { theme: 'dawn', spotId: DEFAULT_SPOT_ID };

/** The spots the app offers: Ireland only for 1.0. */
export const APP_SPOTS: readonly Spot[] = SPOTS.filter((spot) => spot.country === 'IE');

function isAppSpotId(value: unknown): value is string {
  return typeof value === 'string' && APP_SPOTS.some((spot) => spot.id === value);
}

/** The chosen spot, or Donabate if the saved one is no longer offered. */
export function appSpot(spotId: string): Spot {
  const spot = APP_SPOTS.find((candidate) => candidate.id === spotId);
  const fallback = APP_SPOTS.find((candidate) => candidate.id === DEFAULT_SPOT_ID);
  if (spot !== undefined) return spot;
  if (fallback === undefined) throw new Error('The default spot is missing from the registry');
  return fallback;
}

/** The spot's name with its Irish name first, as the home header shows it. */
export function spotTitle(spot: Spot): string {
  return spot.irishName === undefined ? spot.name : `${spot.irishName} · ${spot.name}`;
}

export function spotPlace(spot: Spot): string {
  return spot.irishName === undefined ? spot.region : `${spot.irishName} · ${spot.region}`;
}

export interface ThemePreferenceOption {
  value: ThemePreference;
  label: string;
  description: string;
}

export const THEME_PREFERENCES: readonly ThemePreferenceOption[] = [
  { value: 'dawn', label: 'Dawn', description: 'Dark harbour water before first light.' },
  { value: 'day', label: 'Day', description: 'Silver fog and sea glass, for daylight.' },
  { value: 'system', label: 'Match my phone', description: 'Dawn in dark mode, Day in light.' },
];

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'dawn' || value === 'day' || value === 'system';
}

/** Settings read back from storage. Anything missing or unknown falls back to the default. */
export function parseSettings(raw: unknown): AppSettings {
  if (!isRecord(raw)) return DEFAULT_SETTINGS;
  return {
    theme: isThemePreference(raw.theme) ? raw.theme : DEFAULT_SETTINGS.theme,
    spotId: isAppSpotId(raw.spotId) ? raw.spotId : DEFAULT_SETTINGS.spotId,
  };
}

/** The theme to draw, given the choice and the phone's colour scheme. */
export function resolveTheme(
  preference: ThemePreference,
  scheme: 'light' | 'dark' | 'unspecified' | null | undefined
): ThemeName {
  if (preference !== 'system') return preference;
  return scheme === 'light' ? 'day' : 'dawn';
}

/** Light clock and battery icons on the dark themes, dark ones on Day. */
export function statusBarStyleFor(theme: ThemeName): 'light' | 'dark' {
  return theme === 'day' ? 'dark' : 'light';
}

interface StackScreenOptions {
  headerShown: false;
  statusBarStyle: 'light' | 'dark';
}

export function stackScreenOptions(theme: ThemeName): StackScreenOptions {
  return { headerShown: false, statusBarStyle: statusBarStyleFor(theme) };
}

export interface DataSource {
  name: string;
  use: string;
  licence: string;
  url: string;
}

/** Every source the app shows data from, with the credit its licence asks for. */
export const DATA_SOURCES: readonly DataSource[] = [
  {
    name: 'Open-Meteo',
    use: 'Wave, swell and wind forecasts',
    licence: 'CC BY 4.0',
    url: 'https://open-meteo.com',
  },
  {
    name: 'Marine Institute',
    use: 'M2 buoy readings, tide predictions and the Skerries tide gauge',
    licence: 'CC BY 4.0',
    url: 'https://www.marine.ie',
  },
];

export const LEGAL_LINKS = [
  { label: 'Privacy policy', url: 'https://tonnta.surf/privacy' },
  { label: 'Terms of service', url: 'https://tonnta.surf/terms' },
] as const;

export const CONTACT_EMAIL = 'contact@cteic.ie';

export interface VersionParts {
  appVersion: string | null;
  buildNumber: string | null;
  updateId: string | null;
  isEmbeddedLaunch: boolean;
}

/**
 * The version line for support: app version, build number, and which code is
 * running. "Built in" means the code shipped in the store build; otherwise the
 * first 8 characters of the over-the-air update's ID.
 */
export function versionLabel({
  appVersion,
  buildNumber,
  updateId,
  isEmbeddedLaunch,
}: VersionParts): string {
  const version = `${appVersion ?? 'Unknown'}${buildNumber === null ? '' : ` (${buildNumber})`}`;
  const code =
    isEmbeddedLaunch || updateId === null ? 'built in' : `update ${updateId.slice(0, 8)}`;
  return `${version} · ${code}`;
}
