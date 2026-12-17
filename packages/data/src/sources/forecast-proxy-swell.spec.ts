import { describe, expect, it } from 'vitest';

import { parseHourlyConditions } from './forecast-proxy';

const HOUR = {
  time: '2026-12-09T12:00:00Z',
  waveHeightM: 0.6,
  wavePeriodS: 7,
  waveDirectionDeg: 80,
  windSpeedKmh: 12,
  windGustKmh: 20,
  windDirectionDeg: 250,
  windState: 'offshore',
};

describe('Swell trains in the worker payload', () => {
  it('keeps the primary and secondary swell', () => {
    const primarySwell = { heightM: 0.5, periodS: 9, directionDeg: 120 };
    const secondarySwell = { heightM: 0.2, periodS: 12 };
    const hour = parseHourlyConditions({ ...HOUR, primarySwell, secondarySwell });
    expect(hour?.primarySwell).toEqual(primarySwell);
    expect(hour?.secondarySwell).toEqual(secondarySwell);
  });

  it('drops impossible swell values without dropping the hour', () => {
    const hour = parseHourlyConditions({
      ...HOUR,
      primarySwell: { heightM: -1, periodS: 9, directionDeg: 900 },
      secondarySwell: 'none',
    });
    expect(hour?.waveHeightM).toBe(0.6);
    expect(hour?.primarySwell).toEqual({ periodS: 9 });
    expect(hour?.secondarySwell).toBeUndefined();
  });

  it('still reads an hour from a worker that sends no swell', () => {
    const hour = parseHourlyConditions(HOUR);
    expect(hour).toEqual(HOUR);
  });
});
