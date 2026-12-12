import { describe, expect, it, vi } from 'vitest';

import type { StationTideTable } from './use-tide-table';
import { tidesOf, tideTableFor } from './use-tide-table';

vi.mock('react-native', () => ({ AppState: {} }));

const skerries: StationTideTable = {
  stationId: 'Skerries',
  state: {
    status: 'ready',
    tides: [{ time: '2026-12-09T04:58:00Z', kind: 'high', heightM: 1.94 }],
  },
};

describe('tideTableFor', () => {
  it('shows the held table for its own station', () => {
    expect(tideTableFor(skerries, 'Skerries')).toBe(skerries.state);
  });

  it('shows loading, not the last station, once the station changes', () => {
    expect(tideTableFor(skerries, 'Galway_Port')).toEqual({ status: 'loading' });
  });
});

describe('tidesOf', () => {
  it('keeps the last good table while a refresh has failed', () => {
    const previous = tidesOf(skerries.state);
    expect(tidesOf({ status: 'error', previous: previous ?? [] })).toEqual(previous);
  });

  it('has nothing to show while loading or after a first failure', () => {
    expect(tidesOf({ status: 'loading' })).toBeUndefined();
    expect(tidesOf({ status: 'error' })).toBeUndefined();
  });
});
