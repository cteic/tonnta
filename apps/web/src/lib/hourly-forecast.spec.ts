import { describe, expect, it } from 'vitest';

import type { HourlyConditions, TideEvent } from '@tonnta/types';

import {
  buildForecastTimeline,
  buildTideTrace,
  initialForecastSlot,
  slotOnDay,
  summarizeDayParts,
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

describe('three local-day forecast parts', () => {
  it('uses the period from the actual peak hour and does not carry the next day into Night', () => {
    const { slots, days } = buildForecastTimeline(
      [
        hour('2026-07-04T04:00:00Z', 0.9), // 05:00 local: early Night
        { ...hour('2026-07-04T05:00:00Z', 1.2), wavePeriodS: 6 }, // 06:00 Morning
        { ...hour('2026-07-04T06:00:00Z', 0.8), wavePeriodS: 11 },
        hour('2026-07-04T11:00:00Z', 1.7), // 12:00 Afternoon
        hour('2026-07-04T17:00:00Z', 1.3), // 18:00 late Night
        hour('2026-07-04T23:00:00Z', 3.2), // Next date in Dublin
      ],
      [],
      'Europe/Dublin'
    );
    const parts = summarizeDayParts(slots, days[0]?.key ?? '');
    expect(parts.map((part) => part.label)).toEqual(['Morning', 'Afternoon', 'Night']);
    expect(parts.map((part) => [part.peak?.heightM, part.peak?.periodS])).toEqual([
      [1.2, 6],
      [1.7, 7],
      [1.3, 7],
    ]);
    const nightPeak = parts[2]?.peak?.index;
    expect(nightPeak === undefined ? undefined : slots[nightPeak]?.clock).toBe('18:00');
  });

  it('keeps missing parts empty and allows an hourly jump only if that part intersects the forecast', () => {
    const { slots, days } = buildForecastTimeline(
      [hour('2026-07-04T08:00:00Z', 0), hour('2026-07-04T18:00:00Z', 0.8)],
      [],
      'Europe/Dublin'
    );
    const parts = summarizeDayParts(slots, days[0]?.key ?? '');
    expect(parts[0]?.peak?.heightM).toBe(0);
    expect(parts[1]?.peak).toBeUndefined();
    expect(parts[1]?.firstIndex).toBeDefined();
    const absent = summarizeDayParts(slots, 'Another day');
    expect(absent.every((part) => part.firstIndex === undefined && part.peak === undefined)).toBe(
      true
    );
  });
});
