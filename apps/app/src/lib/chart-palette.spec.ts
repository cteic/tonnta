import { describe, expect, it } from 'vitest';

import { colors } from '@tonnta/ui/theme';

import { baseThemeName, chartPalette } from './chart-palette';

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
    expect(day.marker).toBe(colors.dawnAmberDeep);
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
