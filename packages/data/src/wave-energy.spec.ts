import { describe, expect, it } from 'vitest';

import { estimateWaveEnergyKj } from './wave-energy';

describe('deep-water wave energy estimate', () => {
  it('matches a one-metre-by-one-wavelength strip and responds to height and period', () => {
    expect(estimateWaveEnergyKj(1, 10)).toBe(98);
    expect(estimateWaveEnergyKj(2, 10)).toBe(392);
    expect(estimateWaveEnergyKj(1, 20)).toBe(392);
    expect(estimateWaveEnergyKj(0, 5)).toBe(0);
  });

  it('withholds invalid heights and periods', () => {
    expect(estimateWaveEnergyKj(-1, 7)).toBeUndefined();
    expect(estimateWaveEnergyKj(1, Number.NaN)).toBeUndefined();
    expect(estimateWaveEnergyKj(1, 0)).toBeUndefined();
  });
});
