import { describe, expect, it } from 'vitest';

import type { HourlyConditions, TideEvent } from '@tonnta/types';

import {
  buildForecastTimeline,
  buildTideTrace,
  initialForecastSlot,
  slotOnDay,
} from './hourly-forecast';

function hour(time: string, waveHeightM = 0.6): HourlyConditions {
  return {
    time,
    waveHeightM,
    wavePeriodS: 7,
    waveDirectionDeg: 90,
    windSpeedKmh: 12,
    windDirectionDeg: 0,
    windGustKmh: 15,
    windState: 'cross',
  };
}

describe('hourly forecast timeline', () => {
  it('reserves missing hours, preserves exact tide times and never extends past the provider data', () => {
    const tide: TideEvent = { time: '2026-07-04T11:27:00Z', kind: 'high', heightM: 1.85 };
    const previous: TideEvent = { ...tide, time: '2026-07-04T09:49:00Z' };
    const { slots } = buildForecastTimeline(
      [hour('2026-07-04T12:00:00Z'), hour('2026-07-04T10:00:00Z')],
      [previous, tide],
      'Europe/Dublin'
    );
    expect(slots.map((slot) => slot.clock)).toEqual(['11:00', '12:00', '13:00']);
    expect(slots.map((slot) => slot.hour?.waveHeightM)).toEqual([0.6, undefined, 0.6]);
    expect(slots.map((slot) => slot.tides)).toEqual([[], [tide], []]);
    expect(initialForecastSlot(slots, Date.parse('2026-07-04T11:35:00Z'))).toBe(1);
  });

  it('keeps distinct clock hours when Ireland moves its clocks back', () => {
    const { slots } = buildForecastTimeline(
      [hour('2026-10-25T00:00:00Z'), hour('2026-10-25T02:00:00Z')],
      [],
      'Europe/Dublin'
    );
    expect(slots.map((slot) => `${slot.clock} ${slot.offset}`)).toEqual([
      '01:00 GMT+1',
      '01:00 GMT',
      '02:00 GMT',
    ]);
  });

  it('uses the tallest component on any day for a fixed scale and preserves local time on day jump', () => {
    const { slots, days, scale } = buildForecastTimeline(
      [
        hour('2026-07-04T09:00:00Z'),
        { ...hour('2026-07-05T12:00:00Z'), secondarySwell: { heightM: 4.2 } },
      ],
      [],
      'Europe/Dublin'
    );
    expect(scale).toBe(6);
    expect(days).toHaveLength(2);
    const day = days[1];
    if (day === undefined) throw new Error('Second forecast day missing');
    expect(slots[slotOnDay(slots, day, slots[0])]?.clock).toBe('10:00');
  });
});

describe('station tide predictions', () => {
  it('uses exact reported hour readings and breaks across any missing five-minute interval', () => {
    const samples = [
      { time: '2026-07-04T10:00:00Z', levelM: 0.3 },
      { time: '2026-07-04T10:05:00Z', levelM: 0.27 },
      { time: '2026-07-04T10:15:00Z', levelM: 0.1 },
      { time: '2026-07-04T10:20:00Z', levelM: 0 },
      { time: '2026-07-04T12:00:00Z', levelM: -1.2 },
    ];
    const start = Date.parse('2026-07-04T10:00:00Z');
    const end = Date.parse('2026-07-04T11:00:00Z');
    const trace = buildTideTrace(samples, start, end);
    expect(trace.runs.map((run) => run.map(({ levelM }) => levelM))).toEqual([
      [0.3, 0.27],
      [0.1, 0],
    ]);
    expect(trace.exact.get(start)).toBe(0.3);
    expect(trace.exact.get(end)).toBeUndefined();
  });
});
