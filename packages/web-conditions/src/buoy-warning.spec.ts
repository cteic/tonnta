import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchBuoyObservation,
  fetchHourlyConditions,
  fetchTideEvents,
  fetchWaterQualityAlert,
} from '@tonnta/data';

import { loadSpotConditions } from './conditions';

vi.mock('@tonnta/data', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  fetchHourlyConditions: vi.fn(),
  fetchTideEvents: vi.fn(),
  fetchBuoyObservation: vi.fn(),
  fetchWaterQualityAlert: vi.fn(),
}));

const BUOY_WARNING = "The buoy hasn't reported";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchHourlyConditions).mockResolvedValue([]);
  vi.mocked(fetchTideEvents).mockResolvedValue([]);
  vi.mocked(fetchWaterQualityAlert).mockResolvedValue(undefined);
});

describe('Buoy warning on the conditions page', () => {
  it('warns when the buoy fetch fails', async () => {
    vi.mocked(fetchBuoyObservation).mockRejectedValue(new Error('ERDDAP IWBNetwork: HTTP 500'));
    const value = await loadSpotConditions('donabate');
    expect(value.warnings.join(' ')).toContain(BUOY_WARNING);
  });

  it('warns when the buoy has sent no reading in its window', async () => {
    vi.mocked(fetchBuoyObservation).mockResolvedValue(undefined);
    const value = await loadSpotConditions('donabate');
    expect(value.buoy).toBeUndefined();
    expect(value.warnings.join(' ')).toContain(BUOY_WARNING);
  });

  it('does not warn when the buoy has a reading', async () => {
    vi.mocked(fetchBuoyObservation).mockResolvedValue({
      stationId: 'M2',
      time: '2026-12-08T13:00:00Z',
      source: 'marine-institute',
      waveHeightM: 0.7,
    });
    const value = await loadSpotConditions('donabate');
    expect(value.warnings.join(' ')).not.toContain(BUOY_WARNING);
  });
});
