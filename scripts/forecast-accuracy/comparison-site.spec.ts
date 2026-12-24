import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  combinedHeight,
  headlineComponent,
  localHourToUtc,
  parseComparisonForecast,
} from './comparison-site.ts';

// The fixture copies the page's markup shape. Every number in it is made up.
const html = readFileSync(new URL('./fixtures/comparison-page.html', import.meta.url), 'utf8');
const forecast = parseComparisonForecast(html, 'Europe/Dublin');

describe('comparison page parser', () => {
  it('reads when the forecast was issued', () => {
    expect(forecast.issued).toBe('11 am 24 Dec 2026');
  });

  it('gives each slot a UTC time from the local date and hour', () => {
    expect(forecast.slots.map((slot) => slot.time)).toEqual([
      '2026-12-24T09:00:00.000Z',
      '2026-12-24T15:00:00.000Z',
      '2026-12-24T21:00:00.000Z',
      '2027-06-25T08:00:00.000Z',
    ]);
  });

  it('reads swells and wind waves, and marks a sheltered component', () => {
    expect(forecast.slots[1]?.components).toEqual([
      { kind: 'swell', heightM: 0.7, periodS: 5, from: 'SSE', energyKj: 30, sheltered: false },
      { kind: 'swell', heightM: 0.1, periodS: 18, from: 'SE', energyKj: 13, sheltered: false },
      { kind: 'wind-wave', heightM: 0.5, periodS: 3, from: 'SW', energyKj: 4, sheltered: true },
    ]);
  });

  it('reads wind speed and direction', () => {
    expect(forecast.slots[0]?.windSpeedKmh).toBe(28);
    expect(forecast.slots[0]?.windFrom).toBe('SW');
  });

  it('keeps an empty slot empty', () => {
    expect(forecast.slots[2]).toEqual({
      time: '2026-12-24T21:00:00.000Z',
      components: [],
      windSpeedKmh: undefined,
      windFrom: undefined,
    });
  });

  it('returns no slots for a page without the table', () => {
    expect(parseComparisonForecast('<html></html>', 'Europe/Dublin').slots).toEqual([]);
  });
});

describe('wave components', () => {
  it('combines heights as the root of the summed squares', () => {
    expect(combinedHeight(forecast.slots[0]?.components ?? [])).toBeCloseTo(0.5);
    expect(combinedHeight([])).toBeUndefined();
  });

  it('takes the component with the most energy as the headline', () => {
    expect(headlineComponent(forecast.slots[0]?.components ?? [])?.periodS).toBe(20);
  });
});

describe('local time', () => {
  it('follows summer time', () => {
    expect(localHourToUtc('2026-12-24', 9, 'Europe/Dublin')).toBe('2026-12-24T09:00:00.000Z');
    expect(localHourToUtc('2027-06-25', 9, 'Europe/Dublin')).toBe('2027-06-25T08:00:00.000Z');
  });
});
