import { describe, expect, it, vi } from 'vitest';

import type { BuoyObservation } from '@tonnta/types';

import type { StationState } from './use-buoy';
import { buoyStateFor } from './use-buoy';

vi.mock('react-native', () => ({ AppState: {} }));

const reading: BuoyObservation = {
  stationId: 'M2',
  time: '2026-12-09T13:00:00Z',
  waveHeightM: 1.2,
  source: 'marine-institute',
};

const m2: StationState = {
  stationId: 'M2',
  state: { status: 'ready', observation: reading },
};

describe('buoyStateFor', () => {
  it('shows the held reading for its own station', () => {
    expect(buoyStateFor(m2, 'M2')).toEqual({ status: 'ready', observation: reading });
  });

  it('shows loading, not the last buoy, once the station changes', () => {
    expect(buoyStateFor(m2, 'M3')).toEqual({ status: 'loading' });
  });

  it('shows loading when the new spot has no buoy', () => {
    expect(buoyStateFor(m2, undefined)).toEqual({ status: 'loading' });
  });
});
