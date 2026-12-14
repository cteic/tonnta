import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  assessHour,
  fetchBuoyObservation,
  fetchHourlyConditions,
  fetchTideEvents,
  fetchWaterQualityAlert,
  getSpot,
} from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';

import { loadSpotConditions, toPublicConditions } from './conditions';
import { surfConditionsAt } from './live-conditions';

vi.mock('@tonnta/data', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  fetchHourlyConditions: vi.fn(),
  fetchTideEvents: vi.fn(),
  fetchBuoyObservation: vi.fn(),
  fetchWaterQualityAlert: vi.fn(),
}));

const start = Date.parse('2026-07-04T00:00:00Z');
const noon = start + 12 * 3_600_000;

/** Clean, calm, GO-worthy sea, so the verdict engine has something to say. */
const hours: HourlyConditions[] = Array.from({ length: 48 }, (_, i) => ({
  time: new Date(start + i * 3_600_000).toISOString(),
  waveHeightM: 0.8,
  wavePeriodS: 9,
  waveDirectionDeg: 70,
  windSpeedKmh: 12,
  windGustKmh: 18,
  windDirectionDeg: 250,
  windState: 'offshore',
  seaTempC: 17,
}));

/** Anything the verdict engines produce, by key or by value. */
const VERDICT_SHAPED =
  /"(verdict|reason|result|swimNow|swimWindows|swimFirstLight|withheld)"|"(go|maybe|flat|ok|no)"/;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(noon);
  vi.mocked(fetchHourlyConditions).mockResolvedValue(hours);
  vi.mocked(fetchTideEvents).mockResolvedValue([]);
  vi.mocked(fetchBuoyObservation).mockResolvedValue(undefined);
  vi.mocked(fetchWaterQualityAlert).mockResolvedValue(undefined);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Conditions sent to the surf page', () => {
  it('starts from an hour the verdict engine calls GO, so the check below means something', async () => {
    const spot = getSpot('donabate');
    const value = await loadSpotConditions('donabate');
    if (spot === undefined || value.currentHour === undefined) throw new Error('Missing fixture');
    expect(assessHour(value.currentHour, spot).verdict).toBe('go');
  });

  it('carries no verdict, reason or swim verdict in daylight', async () => {
    const page = toPublicConditions(await loadSpotConditions('donabate'));
    expect(page.headline.kind).toBe('hour');
    expect(JSON.stringify(page)).not.toMatch(VERDICT_SHAPED);
  });

  it('carries none after dark or after the browser clock refreshes it', async () => {
    const page = toPublicConditions(await loadSpotConditions('donabate'));
    const night = start + 22 * 3_600_000;
    const dark = surfConditionsAt({ ...page, loadedAt: night - 60_000 }, night);
    expect(dark.headline.kind).toBe('dark');
    expect(JSON.stringify(dark)).not.toMatch(VERDICT_SHAPED);
    expect(JSON.stringify(surfConditionsAt(page, noon + 60_000))).not.toMatch(VERDICT_SHAPED);
  });
});
