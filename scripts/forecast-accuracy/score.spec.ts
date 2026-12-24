import { describe, expect, it } from 'vitest';

import {
  circularDifference,
  forecastsFromSnapshot,
  leadBucket,
  observationsFromSnapshot,
  pairForecasts,
  summarise,
} from './score.ts';

const HOUR = 3_600_000;
const T0 = Date.parse('2026-12-24T12:00:00Z');

function snapshot(retrievedAt: string, heights: (number | null)[], readings: unknown[][]) {
  return {
    retrievedAt,
    points: [
      {
        id: 'M2',
        kind: 'buoy',
        marine: {
          hourly: {
            time: ['2026-12-24T12:00', '2026-12-24T13:00', '2026-12-24T14:00'],
            wave_height_marine_best_match: heights,
            wave_direction_marine_best_match: [350, 350, 350],
          },
        },
        wind: {
          hourly: {
            time: ['2026-12-24T12:00', '2026-12-24T13:00', '2026-12-24T14:00'],
            wind_speed_10m: [20, 20, 20],
          },
        },
      },
      {
        id: 'donabate',
        kind: 'spot',
        marine: {
          hourly: { time: ['2026-12-24T12:00'], wave_height_marine_best_match: [0.6] },
        },
      },
    ],
    buoys: {
      table: {
        columnNames: ['station_id', 'time', 'WaveHeight', 'MeanWaveDirection', 'WindSpeed'],
        rows: readings,
      },
    },
  };
}

describe('circular direction error', () => {
  it('takes the short way round north', () => {
    expect(circularDifference(350, 10)).toBe(-20);
    expect(circularDifference(10, 350)).toBe(20);
  });

  it('is zero for equal bearings and 180 for opposite ones', () => {
    expect(circularDifference(90, 90)).toBe(0);
    expect(circularDifference(270, 90)).toBe(180);
  });
});

describe('lead-time buckets', () => {
  it('puts the first six hours in the 0 bucket', () => {
    expect(leadBucket(0)).toBe(0);
    expect(leadBucket(5.9)).toBe(0);
  });

  it('puts a forecast within six hours of a later bucket in that bucket', () => {
    expect(leadBucket(18)).toBe(24);
    expect(leadBucket(30)).toBe(24);
    expect(leadBucket(48)).toBe(48);
    expect(leadBucket(126)).toBe(120);
  });

  it('leaves out a forecast between buckets, and any time before the fetch', () => {
    expect(leadBucket(6)).toBeUndefined();
    expect(leadBucket(31)).toBeUndefined();
    expect(leadBucket(-1)).toBeUndefined();
  });
});

describe('pairing forecasts with buoy readings', () => {
  it('pairs by station, variable and valid time only', () => {
    const data = snapshot(
      '2026-12-24T12:00:00Z',
      [1, 2, 3],
      [['M2', '2026-12-24T13:00:00Z', 2.5, null, null]]
    );
    const pairs = pairForecasts(forecastsFromSnapshot(data), observationsFromSnapshot(data));
    expect(pairs).toEqual([
      {
        station: 'M2',
        variable: 'height',
        model: 'marine_best_match',
        lead: 0,
        forecast: 2,
        observed: 2.5,
      },
    ]);
  });

  it('keeps a missing reading and a missing forecast missing', () => {
    const data = snapshot(
      '2026-12-24T12:00:00Z',
      [1, null, 3],
      [
        ['M2', '2026-12-24T12:00:00Z', null, null, null],
        ['M2', '2026-12-24T13:00:00Z', 2.5, null, null],
      ]
    );
    const pairs = pairForecasts(forecastsFromSnapshot(data), observationsFromSnapshot(data));
    expect(pairs).toEqual([]);
  });

  it('does not pair a time before the forecast was fetched', () => {
    const data = snapshot(
      '2026-12-24T13:30:00Z',
      [1, 2, 3],
      [['M2', '2026-12-24T13:00:00Z', 2.5, null, null]]
    );
    expect(pairForecasts(forecastsFromSnapshot(data), observationsFromSnapshot(data))).toEqual([]);
  });

  it('counts a reading once when two snapshots both hold it', () => {
    const reading = ['M2', '2026-12-24T14:00:00Z', 3.5, null, null];
    const first = snapshot('2026-12-24T12:00:00Z', [1, 2, 3], [reading]);
    const second = snapshot('2026-12-24T13:00:00Z', [1, 2, 3], [reading]);
    const forecasts = forecastsFromSnapshot(first);
    const observations = [...observationsFromSnapshot(first), ...observationsFromSnapshot(second)];
    expect(pairForecasts(forecasts, observations)).toHaveLength(1);
  });

  it('reads forecasts for buoy positions only', () => {
    const data = snapshot('2026-12-24T12:00:00Z', [1, 2, 3], []);
    expect(new Set(forecastsFromSnapshot(data).map((forecast) => forecast.station))).toEqual(
      new Set(['M2'])
    );
  });

  it('converts buoy wind from knots to km/h', () => {
    const data = snapshot(
      '2026-12-24T12:00:00Z',
      [1, 2, 3],
      [['M2', '2026-12-24T12:00:00Z', null, null, 10]]
    );
    expect(observationsFromSnapshot(data)).toEqual([
      { station: 'M2', variable: 'wind-speed', time: T0, value: 18.52 },
    ]);
  });
});

describe('summary', () => {
  it('reports bias, mean absolute error and the sample count', () => {
    const base = {
      station: 'M2',
      variable: 'height',
      model: 'marine_best_match',
      lead: 0,
    } as const;
    const [row] = summarise([
      { ...base, forecast: 1, observed: 2 },
      { ...base, forecast: 3, observed: 2 },
      { ...base, forecast: 1, observed: 1.5 },
    ]);
    expect(row?.count).toBe(3);
    expect(row?.bias).toBeCloseTo(-0.5 / 3);
    expect(row?.meanAbsoluteError).toBeCloseTo(2.5 / 3);
  });

  it('uses circular error for directions', () => {
    const data = snapshot(
      '2026-12-24T12:00:00Z',
      [1, 2, 3],
      [['M2', '2026-12-24T12:00:00Z', null, 10, null]]
    );
    const rows = summarise(
      pairForecasts(forecastsFromSnapshot(data), observationsFromSnapshot(data))
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.bias).toBe(-20);
    expect(rows[0]?.meanAbsoluteError).toBe(20);
  });

  it('keeps lead times apart', () => {
    const base = { station: 'M2', variable: 'height', model: 'marine_best_match' } as const;
    const rows = summarise([
      { ...base, lead: 0, forecast: 1, observed: 1 },
      { ...base, lead: 24, forecast: 2, observed: 1 },
    ]);
    expect(rows.map((row) => [row.lead, row.bias])).toEqual([
      [0, 0],
      [24, 1],
    ]);
  });
});

describe('time parsing', () => {
  it('reads a forecast 30 hours ahead into the 24 hour bucket', () => {
    const data = {
      retrievedAt: new Date(T0 - 30 * HOUR).toISOString(),
      points: [
        {
          id: 'M3',
          kind: 'buoy',
          marine: { hourly: { time: ['2026-12-24T12:00'], wave_height_ewam: [4] } },
        },
      ],
      buoys: {
        table: {
          columnNames: ['station_id', 'time', 'WaveHeight'],
          rows: [['M3', '2026-12-24T12:00:00Z', 5]],
        },
      },
    };
    const pairs = pairForecasts(forecastsFromSnapshot(data), observationsFromSnapshot(data));
    expect(pairs).toEqual([
      { station: 'M3', variable: 'height', model: 'ewam', lead: 24, forecast: 4, observed: 5 },
    ]);
  });
});
