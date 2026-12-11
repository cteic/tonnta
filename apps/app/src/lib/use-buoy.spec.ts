import { describe, expect, it, vi } from 'vitest';

import type { StationState } from './use-buoy';
import { buoyStateFor } from './use-buoy';

vi.mock('react-native', () => ({ AppState: {} }));

const m2: StationState = {
  stationId: 'M2',
  state: { status: 'ready', observation: undefined },
};

describe('buoyStateFor', () => {
  it('shows the held reading for its own station', () => {
    expect(buoyStateFor(m2, 'M2')).toBe(m2.state);
  });

  it('shows loading, not the last buoy, once the station changes', () => {
    expect(buoyStateFor(m2, 'M3')).toEqual({ status: 'loading' });
  });

  it('shows loading when the new spot has no buoy', () => {
    expect(buoyStateFor(m2, undefined)).toEqual({ status: 'loading' });
  });
});
