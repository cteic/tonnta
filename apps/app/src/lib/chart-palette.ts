import type { ThemeName } from '@tonnta/types';
import { colors } from '@tonnta/ui/theme';

export interface ChartPalette {
  /** Shading over the hours of darkness. */
  night: string;
  nightOpacity: number;
  wave: string;
  wind: string;
  marker: string;
  label: string;
}

/** Chart colours that stay readable on each theme's background. */
export function chartPalette(theme: ThemeName): ChartPalette {
  if (theme === 'day') {
    return {
      night: colors.mutedOnLight,
      nightOpacity: 0.12,
      wave: colors.inkOnLight,
      wind: colors.mutedOnLight,
      marker: colors.dawnAmberDeep,
      label: colors.mutedOnLight,
    };
  }
  return {
    night: colors.inkOnLight,
    nightOpacity: 0.35,
    wave: colors.fog,
    wind: colors.mutedOnDark,
    marker: colors.dawnAmber,
    label: colors.mutedOnDark,
  };
}

/** Tamagui reports sub-themes such as `day_Button`; the base name decides the palette. */
export function baseThemeName(name: string): ThemeName {
  return name.startsWith('day') ? 'day' : 'dawn';
}
