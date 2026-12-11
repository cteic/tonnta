import { useEffect, useState } from 'react';

import { AppState } from 'react-native';

import { fetchBuoyObservation } from '@tonnta/data';
import type { BuoyObservation } from '@tonnta/types';

export type BuoyState =
  | { status: 'loading' }
  | { status: 'ready'; observation: BuoyObservation | undefined }
  | { status: 'error'; previous?: BuoyObservation };

const REFRESH_MS = 15 * 60_000;

export interface StationState {
  stationId: string | undefined;
  state: BuoyState;
}

/** Latest buoy reading, refreshed while foregrounded and on return to the app. */
export function useBuoy(stationId: string | undefined): BuoyState {
  const [held, setHeld] = useState<StationState>({ stationId, state: { status: 'loading' } });

  useEffect(() => {
    if (stationId === undefined) {
      setHeld({ stationId, state: { status: 'ready', observation: undefined } });
      return undefined;
    }
    let cancelled = false;
    let previous: BuoyObservation | undefined;
    const refresh = async () => {
      try {
        const observation = await fetchBuoyObservation(stationId);
        if (cancelled) return;
        previous = observation ?? previous;
        setHeld({ stationId, state: { status: 'ready', observation } });
      } catch {
        if (!cancelled)
          setHeld({
            stationId,
            state: previous === undefined ? { status: 'error' } : { status: 'error', previous },
          });
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => {
      cancelled = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [stationId]);

  return buoyStateFor(held, stationId);
}

export function buoyStateFor(held: StationState, stationId: string | undefined): BuoyState {
  return held.stationId === stationId ? held.state : { status: 'loading' };
}

/** The reading to show: the latest, or the last good one while a refresh has failed. */
export function latestObservation(state: BuoyState): BuoyObservation | undefined {
  if (state.status === 'ready') return state.observation;
  if (state.status === 'error') return state.previous;
  return undefined;
}
