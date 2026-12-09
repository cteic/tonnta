import { isRecord } from '@tonnta/data';
import type { ThemeName } from '@tonnta/types';

/** The look the person chose: one of the two themes, or whatever the phone uses. */
export type ThemePreference = ThemeName | 'system';

export interface AppSettings {
  theme: ThemePreference;
}

/** Dawn stays the default, so nobody's app changes look until they choose. */
export const DEFAULT_SETTINGS: AppSettings = { theme: 'dawn' };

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
  return { theme: isThemePreference(raw.theme) ? raw.theme : DEFAULT_SETTINGS.theme };
}

/** The theme to draw, given the choice and the phone's colour scheme. */
export function resolveTheme(
  preference: ThemePreference,
  scheme: 'light' | 'dark' | 'unspecified' | null | undefined
): ThemeName {
  if (preference !== 'system') return preference;
  return scheme === 'light' ? 'day' : 'dawn';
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
