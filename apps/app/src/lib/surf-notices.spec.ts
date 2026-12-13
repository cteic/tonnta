import { describe, expect, it } from 'vitest';

import type { HourlyConditions } from '@tonnta/types';

import { FIRST_LIGHT_THUNDERSTORM_NOTICE, surfNotices, THUNDERSTORM_NOTICE } from './surf-forecast';

const HOUR: HourlyConditions = {
  time: '2026-12-21T12:00:00.000Z',
  waveHeightM: 0.6,
  wavePeriodS: 5,
  waveDirectionDeg: 80,
  windSpeedKmh: 12,
  windGustKmh: 16,
  windDirectionDeg: 250,
  windState: 'offshore',
};
const NOW = Date.parse('2026-12-21T12:20:00Z');
const WARNING =
  'Conditions could not be refreshed. Showing previously retrieved data; the bathing restriction has not been confirmed lifted. Check current local advice.';
const storm = (time: string, weatherCode = 95): HourlyConditions => ({
  ...HOUR,
  time,
  weatherCode,
});

describe('notices above the surf facts', () => {
  it('shows a failed-refresh warning with the retained forecast, and with no forecast at all', () => {
    expect(surfNotices({ refreshWarning: WARNING, forecast: [HOUR], now: NOW })).toEqual([WARNING]);
    expect(surfNotices({ refreshWarning: WARNING, forecast: [], now: NOW })).toEqual([WARNING]);
  });
  it('states a thunderstorm in the interval covering now as a fact', () => {
    expect(
      surfNotices({ refreshWarning: undefined, forecast: [storm(HOUR.time)], now: NOW })
    ).toEqual([THUNDERSTORM_NOTICE]);
    expect(
      surfNotices({ refreshWarning: WARNING, forecast: [storm(HOUR.time, 99)], now: NOW })
    ).toEqual([WARNING, THUNDERSTORM_NOTICE]);
  });
  it('finds the storm when the interval starts between hour boundaries', () => {
    const offHour = storm('2026-12-21T11:30:00.000Z');
    expect(surfNotices({ refreshWarning: undefined, forecast: [offHour], now: NOW })).toEqual([
      THUNDERSTORM_NOTICE,
    ]);
  });
  it('ignores a storm in an interval that does not cover now', () => {
    const later = storm('2026-12-21T14:00:00.000Z');
    expect(surfNotices({ refreshWarning: undefined, forecast: [later], now: NOW })).toEqual([]);
  });
  it('states a thunderstorm at first light when the current hour is clear', () => {
    const firstLight = storm('2026-12-22T08:00:00.000Z');
    expect(
      surfNotices({ refreshWarning: undefined, forecast: [HOUR], now: NOW, firstLight })
    ).toEqual([FIRST_LIGHT_THUNDERSTORM_NOTICE]);
  });
  it('shows nothing for a calm hour with a successful refresh', () => {
    const calm = { ...HOUR, weatherCode: 3 };
    expect(
      surfNotices({ refreshWarning: undefined, forecast: [calm], now: NOW, firstLight: calm })
    ).toEqual([]);
  });
  it('gives no verdict or advice', () => {
    for (const notice of [THUNDERSTORM_NOTICE, FIRST_LIGHT_THUNDERSTORM_NOTICE])
      expect(notice).not.toMatch(/\bGO\b|stay out|verdict/i);
  });
});
