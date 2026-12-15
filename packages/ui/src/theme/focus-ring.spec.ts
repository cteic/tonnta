import { describe, expect, it } from 'vitest';

import { colors } from './colors';

function channel(hex: string, at: number): number {
  const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(one: string, other: string): number {
  const light = Math.max(luminance(one), luminance(other));
  const dark = Math.min(luminance(one), luminance(other));
  return (light + 0.05) / (dark + 0.05);
}

describe('the accent colour as a focus ring', () => {
  it('stands out from the page behind it on the Dawn theme', () => {
    expect(contrast(colors.dawnAmber, colors.harbour)).toBeGreaterThanOrEqual(3);
  });

  it('stands out from the page behind it on the Day theme', () => {
    expect(contrast(colors.dawnAmberDeep, colors.fog)).toBeGreaterThanOrEqual(3);
  });
});
