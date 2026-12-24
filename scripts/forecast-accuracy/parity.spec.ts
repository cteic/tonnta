import { describe, expect, it } from 'vitest';

import { compareConditions } from './parity.ts';

const marine = {
  hourly: {
    time: ['2026-12-24T14:00', '2026-12-24T15:00'],
    wave_height: [0.64, 0.66],
    wave_period: [3.95, 4],
    wave_direction: [185, 186],
    sea_surface_temperature: [9.9, null],
  },
};
const wind = {
  hourly: {
    time: ['2026-12-24T14:00', '2026-12-24T15:00'],
    wind_speed_10m: [28.8, 30.6],
    wind_gusts_10m: [48.2, 50.8],
    wind_direction_10m: [244, 244],
  },
};

function hour(time: string, overrides: Record<string, number> = {}) {
  return {
    time,
    waveHeightM: 0.64,
    wavePeriodS: 3.95,
    waveDirectionDeg: 185,
    windSpeedKmh: 28.8,
    windGustKmh: 48.2,
    windDirectionDeg: 244,
    seaTempC: 9.9,
    ...overrides,
  };
}

describe('worker parity with Open-Meteo', () => {
  it('finds no difference when the worker passes the source values through', () => {
    expect(compareConditions({ hours: [hour('2026-12-24T14:00:00Z')] }, marine, wind)).toEqual([]);
  });

  it('reports a changed value with the hour and the field', () => {
    const worker = { hours: [hour('2026-12-24T14:00:00Z', { waveHeightM: 0.7 })] };
    expect(compareConditions(worker, marine, wind)).toEqual([
      { time: '2026-12-24T14:00:00Z', field: 'waveHeightM', worker: 0.7, source: 0.64 },
    ]);
  });

  it('catches values shifted by one hour', () => {
    const worker = { hours: [hour('2026-12-24T15:00:00Z')] };
    const fields = compareConditions(worker, marine, wind).map((difference) => difference.field);
    expect(fields).toContain('waveHeightM');
    expect(fields).toContain('windSpeedKmh');
  });

  it('does not count an hour the worker left out', () => {
    expect(compareConditions({ hours: [] }, marine, wind)).toEqual([]);
  });

  it('accepts a reading that is missing on both sides', () => {
    const worker = {
      hours: [
        {
          time: '2026-12-24T15:00:00Z',
          waveHeightM: 0.66,
          wavePeriodS: 4,
          waveDirectionDeg: 186,
          windSpeedKmh: 30.6,
          windGustKmh: 50.8,
          windDirectionDeg: 244,
        },
      ],
    };
    expect(compareConditions(worker, marine, wind)).toEqual([]);
  });

  it('reports a worker hour the source does not hold', () => {
    const worker = { hours: [hour('2026-12-25T09:00:00Z')] };
    expect(compareConditions(worker, marine, wind)).toHaveLength(7);
  });
});
