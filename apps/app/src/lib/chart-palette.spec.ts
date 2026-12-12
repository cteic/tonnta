import { describe, expect, it } from 'vitest';

import { colors } from '@tonnta/ui/theme';

import { baseThemeName, chartPalette } from './chart-palette';

type Rgb = readonly [number, number, number];

const WAVE_AREA_OPACITY = 0.18;

function toRgb(hex: string): Rgb {
  const channel = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16);
  return [channel(1), channel(3), channel(5)];
}

function blend(top: string, opacity: number, under: string | Rgb): Rgb {
  const above = toRgb(top);
  const below = typeof under === 'string' ? toRgb(under) : under;
  const mix = (index: 0 | 1 | 2) => above[index] * opacity + below[index] * (1 - opacity);
  return [mix(0), mix(1), mix(2)];
}

function luminance(colour: Rgb): number {
  const linear = (value: number) => {
    const share = value / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(colour[0]) + 0.7152 * linear(colour[1]) + 0.0722 * linear(colour[2]);
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe('chartPalette', () => {
  it('keeps the Dawn chart as it was', () => {
    expect(chartPalette('dawn')).toMatchObject({
      night: colors.inkOnLight,
      nightOpacity: 0.35,
      wave: colors.fog,
      marker: colors.dawnAmber,
    });
  });

  it('draws the Day chart in dark ink with light night shading', () => {
    const day = chartPalette('day');
    expect(day.wave).toBe(colors.inkOnLight);
    expect(day.nightOpacity).toBeLessThan(chartPalette('dawn').nightOpacity);
  });

  it('keeps the Day marker at 3:1 or better over every chart layer', () => {
    const day = chartPalette('day');
    const night = blend(day.night, day.nightOpacity, colors.fog);
    const waveOverNight = blend(day.wave, WAVE_AREA_OPACITY, night);
    for (const layer of [toRgb(colors.fog), night, waveOverNight]) {
      expect(contrast(toRgb(day.marker), layer)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('baseThemeName', () => {
  it.each([
    ['dawn', 'dawn'],
    ['day', 'day'],
    ['day_Button', 'day'],
    ['unknown', 'dawn'],
  ] as const)('reads %s as %s', (name, base) => {
    expect(baseThemeName(name)).toBe(base);
  });
});
