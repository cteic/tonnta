import { describe, expect, it } from 'vitest';

import { getSpot, headlineFor, summarizeDayFacts, sunTimes } from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';

import type { SpotConditions } from './conditions';
import { conditionsAt, nextConditionsCheckDelay } from './live-conditions';

const donabate = getSpot('donabate');
if (donabate === undefined) throw new Error('Donabate missing');
const spot = donabate;
const start = Date.parse('2026-10-22T00:00:00Z');
const hours: HourlyConditions[] = Array.from({ length: 48 }, (_, i) => ({
  time: new Date(start + i * 3_600_000).toISOString(),
  waveHeightM: 0.6,
  wavePeriodS: 5,
  waveDirectionDeg: 90,
  windSpeedKmh: 12,
  windGustKmh: 16,
  windDirectionDeg: 250,
  windState: 'offshore',
}));
const initial: SpotConditions = {
  spot,
  loadedAt: start + 12 * 3_600_000,
  hours,
  tides: [],
  days: [],
  dayFacts: [],
  warnings: [],
  swimWindows: [],
  headline: headlineFor(hours, spot, start + 12 * 3_600_000),
  forecastStatus: 'current',
  board: 'longboard',
  swimNow: { verdict: 'ok', reason: 'Calm', nearHighTide: false },
};

describe('Local clock forecast refresh', () => {
  it('changes an already-open daylight screen to dark at sunset', () => {
    const sunset = sunTimes(start + 12 * 3_600_000, spot.latitude, spot.longitude).sunset;
    if (sunset === undefined) throw new Error('Sunset missing');
    expect(conditionsAt({ ...initial, loadedAt: sunset - 60_000 }, sunset - 1).headline.kind).toBe(
      'verdict'
    );
    const dark = conditionsAt({ ...initial, loadedAt: sunset - 60_000 }, sunset + 1);
    expect(dark.headline.kind).toBe('dark');
    expect(dark.swimFirstLight).toBeDefined();
    expect(initial.headline.kind).toBe('verdict');
  });

  it('returns to the current verdict when a sleeping tab resumes after sunrise', () => {
    const sunrise = sunTimes(start + 12 * 3_600_000, spot.latitude, spot.longitude).sunrise;
    if (sunrise === undefined) throw new Error('Sunrise missing');
    const dark = conditionsAt({ ...initial, loadedAt: sunrise - 60_000 }, sunrise - 1);
    const light = conditionsAt(dark, sunrise + 1);
    expect(light.headline.kind).toBe('verdict');
    expect(light.swimFirstLight).toBeUndefined();
  });

  it('requires fresh checks even when downloaded hours still cover tomorrow', () => {
    const stale = conditionsAt(
      { ...initial, dayFacts: summarizeDayFacts(hours, spot) },
      initial.loadedAt + 3_600_000
    );
    expect(stale.headline.kind).toBe('none');
    expect(stale.dayFacts).toEqual([]);
    expect(stale.swimWindows).toEqual([]);
    expect(stale.forecastStatus).toBe('unknown');
    expect(stale.board).toBeUndefined();
  });

  it('does not call an expired forecast current', () => {
    const expired = conditionsAt(initial, start + 72 * 3_600_000);
    expect(expired.currentHour).toBeUndefined();
    expect(expired.forecastStatus).toBe('unknown');
    expect(expired.board).toBeUndefined();
    expect(JSON.stringify(expired)).not.toContain('"flat"');
    expect(expired.swimNow.verdict).toBe('no');
  });
});

describe('Displayed notice and forecast expiry scheduling', () => {
  const at = initial.loadedAt;
  const delay = (loadedAt: number, checkedAt?: number) =>
    nextConditionsCheckDelay(at, spot.latitude, spot.longitude, loadedAt, checkedAt);
  it('wakes at the notice deadline rather than the 15-second polling cap', () => {
    expect(delay(at, at - 899_999)).toBe(1);
    expect(delay(at, at - 890_000)).toBe(10_000);
  });
  it('wakes at a nearer forecast expiry', () => {
    expect(delay(at - 3_599_500, at)).toBe(500);
  });
  it('ignores expired or invalid deadlines without a zero-delay loop', () => {
    expect(delay(at, at - 900_000)).toBe(15_000);
    expect(delay(Number.NaN, Number.NaN)).toBe(15_000);
    expect(delay(at, Number.POSITIVE_INFINITY)).toBe(15_000);
  });
});
