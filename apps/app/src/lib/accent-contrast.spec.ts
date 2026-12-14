import { describe, expect, it } from 'vitest';

import { config } from '@tonnta/ui/tamagui.config';

type Rgb = readonly [number, number, number];

function toRgb(hex: string): Rgb {
  const channel = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16);
  return [channel(1), channel(3), channel(5)];
}

function luminance(colour: Rgb): number {
  const linear = (value: number) => {
    const share = value / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(colour[0]) + 0.7152 * linear(colour[1]) + 0.0722 * linear(colour[2]);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(toRgb(a)), luminance(toRgb(b))].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

function themeColour(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'val' in value) {
    const { val } = value;
    if (typeof val === 'string') return val;
  }
  throw new Error('Not a colour');
}

describe('accent text', () => {
  it.each(['background', 'surface', 'surfaceRaised'] as const)(
    'meets WCAG AA for small text on the Day %s',
    (surface) => {
      const day = config.themes.day;
      expect(contrast(themeColour(day.accent), themeColour(day[surface]))).toBeGreaterThanOrEqual(
        4.5
      );
    }
  );

  it.each(['background', 'surface', 'surfaceRaised'] as const)(
    'meets WCAG AA for small text on the Dawn %s',
    (surface) => {
      const dawn = config.themes.dawn;
      expect(contrast(themeColour(dawn.accent), themeColour(dawn[surface]))).toBeGreaterThanOrEqual(
        4.5
      );
    }
  );
});
