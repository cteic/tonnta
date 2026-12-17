import { describe, expect, it } from 'vitest';

import { estimateWaveEnergyKj } from './wave-energy';

describe('Wave energy estimate', () => {
  it('grows with the square of height and of period', () => {
    expect(estimateWaveEnergyKj(1, 10)).toBeCloseTo(98.1, 1);
    expect(estimateWaveEnergyKj(2, 10)).toBeCloseTo(392.5, 1);
    expect(estimateWaveEnergyKj(1, 20)).toBeCloseTo(392.5, 1);
    expect(estimateWaveEnergyKj(0, 5)).toBe(0);
  });

  it('withholds an answer for heights and periods that cannot be real', () => {
    expect(estimateWaveEnergyKj(-1, 7)).toBeUndefined();
    expect(estimateWaveEnergyKj(1, Number.NaN)).toBeUndefined();
    expect(estimateWaveEnergyKj(1, 0)).toBeUndefined();
  });
});
