import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchBuoyObservation,
  fetchHourlyConditions,
  fetchTideEvents,
  fetchWaterQualityAlert,
} from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';

import { loadSpotConditions } from './conditions';

vi.mock('@tonnta/data', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  fetchHourlyConditions: vi.fn(),
  fetchTideEvents: vi.fn(),
  fetchBuoyObservation: vi.fn(),
  fetchWaterQualityAlert: vi.fn(),
}));

const noon = Date.parse('2026-07-01T12:00:00Z');
const hour: HourlyConditions = {
  time: '2026-07-01T12:00:00Z',
  waveHeightM: 0.6,
  wavePeriodS: 6,
  waveDirectionDeg: 90,
  windSpeedKmh: 8,
  windGustKmh: 12,
  windDirectionDeg: 270,
  windState: 'offshore',
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(noon + 60_000);
  vi.clearAllMocks();
  vi.mocked(fetchTideEvents).mockResolvedValue([]);
  vi.mocked(fetchBuoyObservation).mockResolvedValue(undefined);
  vi.mocked(fetchWaterQualityAlert).mockResolvedValue(undefined);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Missing forecast is unknown, never flat', () => {
  it('reports an unknown forecast with no board when the source fails', async () => {
    vi.mocked(fetchHourlyConditions).mockRejectedValue(new Error('forecast unavailable'));
    const value = await loadSpotConditions('donabate');
    expect(value.forecastStatus).toBe('unknown');
    expect(value.currentHour).toBeUndefined();
    expect(value.board).toBeUndefined();
    expect(JSON.stringify(value)).not.toContain('"flat"');
    expect(value.warnings.join(' ')).toContain('wave forecast');
  });

  it('reports an unknown forecast when no hour covers now', async () => {
    vi.mocked(fetchHourlyConditions).mockResolvedValue([]);
    const value = await loadSpotConditions('donabate');
    expect(value.forecastStatus).toBe('unknown');
    expect(value.board).toBeUndefined();
    expect(JSON.stringify(value)).not.toContain('"flat"');
  });

  it('reports a current forecast and a board tag when the hour is covered', async () => {
    vi.mocked(fetchHourlyConditions).mockResolvedValue([hour]);
    const value = await loadSpotConditions('donabate');
    expect(value.forecastStatus).toBe('current');
    expect(value.currentHour).toEqual(hour);
    expect(value.board).toBeDefined();
    expect(value).not.toHaveProperty('now');
    expect(value).not.toHaveProperty('nextWindow');
  });
});
