import { describe, expect, it } from 'vitest';

import { BUOYS, irishSpots } from './points.ts';
import { renderReport, siteDifferences } from './report.ts';

const snapshot = {
  retrievedAt: '2026-12-24T12:00:00Z',
  points: [
    {
      id: 'M2',
      kind: 'buoy',
      marine: { hourly: { time: ['2026-12-24T13:00'], wave_height_marine_best_match: [1.5] } },
      wind: { hourly: { time: ['2026-12-24T13:00'], wind_speed_10m: [20] } },
    },
    {
      id: 'donabate',
      kind: 'spot',
      marine: {
        hourly: {
          time: ['2026-12-24T15:00'],
          wave_height_marine_best_match: [0.6],
          wave_period_marine_best_match: [4],
        },
      },
      wind: { hourly: { time: ['2026-12-24T15:00'], wind_speed_10m: [30] } },
    },
  ],
  buoys: {
    table: {
      columnNames: ['station_id', 'time', 'WaveHeight'],
      rows: [['M2', '2026-12-24T13:00:00Z', 2]],
    },
  },
  comparison: {
    spot: 'donabate',
    slots: [
      {
        time: '2026-12-24T15:00:00.000Z',
        components: [
          { kind: 'swell', heightM: 0.8, periodS: 6, from: 'S', energyKj: 30, sheltered: false },
          { kind: 'wind-wave', heightM: 0.6, periodS: 3, from: 'S', energyKj: 5, sheltered: false },
        ],
        windSpeedKmh: 25,
        windFrom: 'SW',
      },
    ],
  },
  parity: { attempts: 1, differences: [] },
};

describe('accuracy report', () => {
  it('shows bias, mean absolute error and the sample count per lead time', () => {
    const report = renderReport([snapshot]);
    expect(report).toContain('Forecast and buoy pairs: 1.');
    expect(report).toContain('| marine_best_match | -0.50 / 0.50 (1) | no data |');
    expect(report).toContain('| M2 marine_best_match | -0.50 / 0.50 (1) |');
  });

  it('shows every model for each buoy', () => {
    const second = {
      ...snapshot,
      points: [
        {
          id: 'M2',
          kind: 'buoy',
          marine: {
            hourly: {
              time: ['2026-12-24T13:00'],
              wave_height_marine_best_match: [1.5],
              wave_height_ewam: [2.25],
            },
          },
        },
      ],
    };
    const report = renderReport([second]);
    expect(report).toContain('| M2 marine_best_match | -0.50 / 0.50 (1) |');
    expect(report).toContain('| M2 ewam | +0.25 / 0.25 (1) |');
  });

  it('counts a difference whose retry failed apart from a confirmed one', () => {
    const unconfirmed = {
      ...snapshot,
      parity: { attempts: 2, differences: [], unconfirmed: [{ field: 'waveHeightM' }] },
    };
    const report = renderReport([unconfirmed]);
    expect(report).toContain('differed from Open-Meteo: 0.');
    expect(report).toContain('could not be confirmed because the retry failed: 1.');
  });

  it('counts snapshots that hold no buoy readings', () => {
    const report = renderReport([snapshot, { ...snapshot, buoys: null }]);
    expect(report).toContain('Snapshots without buoy readings: 1.');
  });

  it('pairs a forecast with a reading that only a later snapshot holds', () => {
    const early = { ...snapshot, buoys: null };
    const late = { ...snapshot, retrievedAt: '2026-12-24T18:00:00Z', points: [] };
    expect(renderReport([early, late])).toContain('Forecast and buoy pairs: 1.');
  });

  it('says so when nothing is paired yet', () => {
    expect(renderReport([])).toContain('No paired values yet.');
  });

  it('counts parity failures', () => {
    const failed = {
      ...snapshot,
      parity: { attempts: 2, differences: [{ field: 'waveHeightM' }] },
    };
    expect(renderReport([snapshot, failed])).toContain(
      'Snapshots checked: 2. Snapshots where the worker differed from Open-Meteo: 1.'
    );
  });
});

describe('difference from the comparison site', () => {
  it('compares each slot with the forecast for the same hour', () => {
    const rows = siteDifferences([snapshot]);
    const byMeasure = new Map(rows.map((row) => [row.measure, row]));
    expect(
      byMeasure.get('Wave height against all their components combined')?.meanDifference
    ).toBeCloseTo(0.6 - 1);
    expect(byMeasure.get('Wave height against their headline swell')?.meanDifference).toBeCloseTo(
      -0.2
    );
    expect(byMeasure.get('Wave period against their headline swell')?.meanDifference).toBe(-2);
    expect(byMeasure.get('Wind speed')?.meanDifference).toBe(5);
    expect(rows.every((row) => row.count === 1)).toBe(true);
  });
});

describe('points', () => {
  it('covers the four reporting buoys and every Irish spot', () => {
    expect(BUOYS.map((buoy) => buoy.id)).toEqual(['M2', 'M3', 'M5', 'M6']);
    const spots = irishSpots().map((spot) => spot.id);
    expect(spots).toContain('donabate');
    expect(spots).not.toContain('el-cotillo');
  });
});
