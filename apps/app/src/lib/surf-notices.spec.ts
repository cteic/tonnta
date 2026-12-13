import { describe, expect, it } from 'vitest';

import type { HourlyConditions } from '@tonnta/types';

import { surfNotices, THUNDERSTORM_NOTICE } from './surf-forecast';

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
const WARNING =
  'Conditions could not be refreshed. Showing previously retrieved data; the bathing restriction has not been confirmed lifted. Check current local advice.';

describe('notices above the surf facts', () => {
  it('shows a failed-refresh warning with the retained forecast, and with no forecast at all', () => {
    expect(surfNotices(WARNING, HOUR)).toEqual([WARNING]);
    expect(surfNotices(WARNING, undefined)).toEqual([WARNING]);
  });
  it('states a thunderstorm in the current hour as a fact', () => {
    expect(surfNotices(undefined, { ...HOUR, weatherCode: 95 })).toEqual([THUNDERSTORM_NOTICE]);
    expect(surfNotices(WARNING, { ...HOUR, weatherCode: 99 })).toEqual([
      WARNING,
      THUNDERSTORM_NOTICE,
    ]);
  });
  it('shows nothing for a calm hour with a successful refresh', () => {
    expect(surfNotices(undefined, { ...HOUR, weatherCode: 3 })).toEqual([]);
    expect(surfNotices(undefined, undefined)).toEqual([]);
  });
  it('gives no verdict or advice', () => {
    expect(THUNDERSTORM_NOTICE).not.toMatch(/\bGO\b|stay out|verdict/i);
  });
});
