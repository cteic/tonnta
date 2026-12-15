import { describe, expect, it } from 'vitest';

import type { HourlyConditions } from '@tonnta/types';

import { CREST_PATH, crestsFor, FOAM_PATH } from './crests';
import { buildWaveTimeline } from './timeline';
import { selectedIndexOf, steppedIndex } from './use-hourly-waves';
import { energyText, hourColumnWords, hourHeadline, hourSpokenLabel, swellText } from './words';

const TZ = 'Europe/Dublin';
const BOX = { width: 50, height: 60 };

function hour(time: string, extra: Partial<HourlyConditions> = {}): HourlyConditions {
  return {
    time,
    waveHeightM: 1,
    wavePeriodS: 10,
    waveDirectionDeg: 135,
    windSpeedKmh: 19.4,
    windGustKmh: 30,
    windDirectionDeg: 250,
    windState: 'offshore',
    ...extra,
  };
}

describe('The hours in the strip', () => {
  const now = Date.parse('2026-12-15T22:40:00Z');
  const forecast = [
    hour('2026-12-15T21:00:00Z'),
    hour('2026-12-15T22:00:00Z'),
    hour('2026-12-16T00:00:00Z', { waveHeightM: 2.2 }),
  ];

  it('starts at the hour in progress and keeps a missing hour as a gap', () => {
    const { hours } = buildWaveTimeline(forecast, TZ, now);
    expect(hours.map((slot) => slot.time.slice(11, 16))).toEqual(['22:00', '23:00', '00:00']);
    expect(hours.map((slot) => slot.conditions !== undefined)).toEqual([true, false, true]);
  });

  it('names each local day once, at its first hour', () => {
    const { hours } = buildWaveTimeline(forecast, TZ, now);
    expect(hours[0]?.dayLabel).toContain('15');
    expect(hours[1]?.dayLabel).toBeUndefined();
    expect(hours[2]?.dayLabel).toContain('16');
  });

  it('uses one axis that fits the tallest wave', () => {
    expect(buildWaveTimeline(forecast, TZ, now).scaleM).toBe(3);
  });

  it('is empty when every hour has passed', () => {
    expect(buildWaveTimeline(forecast, TZ, Date.parse('2026-12-17T00:00:00Z')).hours).toEqual([]);
  });
});

describe('The waves drawn for an hour', () => {
  it('draws a wave twice as tall for twice the height', () => {
    const [small] = crestsFor(hour('2026-12-15T22:00:00Z', { waveHeightM: 1 }), 3, BOX);
    const [tall] = crestsFor(hour('2026-12-15T22:00:00Z', { waveHeightM: 2 }), 3, BOX);
    expect(small?.height).toBeCloseTo(20);
    expect(tall?.height).toBeCloseTo(40);
    expect(tall?.y).toBeCloseTo(20);
  });

  it('draws the primary and secondary swell as separate waves', () => {
    const swells = {
      primarySwell: { heightM: 1.5 },
      secondarySwell: { heightM: 0.6 },
    };
    const crests = crestsFor(hour('2026-12-15T22:00:00Z', swells), 3, BOX);
    expect(crests.map(({ tone, height }) => [tone, Math.round(height)])).toEqual([
      ['primary', 30],
      ['secondary', 12],
    ]);
  });

  it('draws one combined wave without separate swells, and none without a forecast', () => {
    const crests = crestsFor(hour('2026-12-15T22:00:00Z'), 3, BOX);
    expect(crests.map((crest) => crest.tone)).toEqual(['combined']);
    expect(crestsFor(undefined, 3, BOX)).toEqual([]);
  });

  it('draws a smaller wave narrower as well as shorter', () => {
    const [small] = crestsFor(hour('2026-12-15T22:00:00Z', { waveHeightM: 0.2 }), 3, BOX);
    const [tall] = crestsFor(hour('2026-12-15T22:00:00Z', { waveHeightM: 3 }), 3, BOX);
    expect(small?.width).toBeLessThan(tall?.width ?? 0);
  });

  it.each([CREST_PATH, FOAM_PATH])('keeps the wave shape inside its unit box', (path) => {
    const numbers = path.match(/\d*\.?\d+/g)?.map(Number) ?? [];
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every((value) => value >= 0 && value <= 1)).toBe(true);
  });
});

describe('The words for an hour', () => {
  const slot = { timeMs: 0, time: '2026-12-15T15:00:00Z' };

  it('gives height, energy and wind', () => {
    const words = hourColumnWords({ ...slot, conditions: hour(slot.time) }, TZ);
    expect(words).toEqual({
      clock: '15:00',
      height: '1.0',
      energy: '98',
      wind: '19',
      windArrowDeg: 70,
    });
  });

  it('does not round a small sea down to no energy', () => {
    expect(energyText(hour(slot.time, { waveHeightM: 0.1, wavePeriodS: 2 }))).toBe('<1');
    expect(energyText(hour(slot.time, { waveHeightM: 0 }))).toBe('0');
  });

  it('says when an hour has no forecast', () => {
    expect(hourColumnWords(slot, TZ).height).toBe('–');
    expect(hourSpokenLabel(slot, TZ)).toContain('Forecast unavailable');
    expect(hourHeadline(slot, TZ)).toContain('Forecast unavailable');
  });

  it('lists only the swell facts the forecast has', () => {
    expect(swellText({ heightM: 0.84, periodS: 9.2, directionDeg: 135 })).toBe(
      '0.8 m · 9 s · from SE'
    );
    expect(swellText({ periodS: 9 })).toBe('9 s');
    expect(swellText(undefined)).toBe('Not available');
  });
});

describe('Choosing an hour', () => {
  const hours = [1, 2, 3].map((timeMs) => ({ timeMs, time: '' }));

  it('stays on the chosen hour and falls back to the first once it has passed', () => {
    expect(selectedIndexOf(hours, 3)).toBe(2);
    expect(selectedIndexOf(hours.slice(1), 3)).toBe(1);
    expect(selectedIndexOf(hours, 0)).toBe(0);
    expect(selectedIndexOf(hours, undefined)).toBe(0);
  });

  it('stops at both ends', () => {
    expect(steppedIndex(3, 2, 1)).toBe(2);
    expect(steppedIndex(3, 0, -1)).toBe(0);
    expect(steppedIndex(3, 0, 1)).toBe(1);
  });
});
