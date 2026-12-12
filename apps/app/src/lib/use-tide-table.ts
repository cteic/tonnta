import { useEffect, useState } from 'react';

import { AppState } from 'react-native';

import { fetchTideEvents } from '@tonnta/data';
import type { TideEvent } from '@tonnta/types';

export type TideTableState =
  | { status: 'loading' }
  | { status: 'ready'; tides: TideEvent[] }
  | { status: 'error'; previous?: TideEvent[] };

export interface StationTideTable {
  stationId: string | undefined;
  state: TideTableState;
}

const REFRESH_MS = 15 * 60_000;
const DAYS_AHEAD = 3;
const PAST_HOURS = 25;

export function tideTableFor(
  held: StationTideTable,
  stationId: string | undefined
): TideTableState {
  return held.stationId === stationId ? held.state : { status: 'loading' };
}

export function tidesOf(state: TideTableState): TideEvent[] | undefined {
  if (state.status === 'ready') return state.tides;
  if (state.status === 'error') return state.previous;
  return undefined;
}

export function useTideTable(stationId: string | undefined): TideTableState {
  const [held, setHeld] = useState<StationTideTable>({ stationId, state: { status: 'loading' } });

  useEffect(() => {
    if (stationId === undefined) {
      setHeld({ stationId, state: { status: 'ready', tides: [] } });
      return undefined;
    }
    let cancelled = false;
    let previous: TideEvent[] | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let request: AbortController | undefined;
    const refresh = async () => {
      request?.abort();
      const current = new AbortController();
      request = current;
      try {
        const tides = await fetchTideEvents(
          stationId,
          DAYS_AHEAD,
          (input, init) => fetch(input, { ...init, signal: current.signal }),
          PAST_HOURS
        );
        if (cancelled || current.signal.aborted) return;
        previous = tides;
        setHeld({ stationId, state: { status: 'ready', tides } });
      } catch {
        if (cancelled || current.signal.aborted) return;
        setHeld({
          stationId,
          state: previous === undefined ? { status: 'error' } : { status: 'error', previous },
        });
      }
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
      request?.abort();
    };
    const start = () => {
      stop();
      void refresh();
      timer = setInterval(() => void refresh(), REFRESH_MS);
    };
    if (AppState.currentState === 'active') start();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') start();
      else stop();
    });
    return () => {
      cancelled = true;
      stop();
      subscription.remove();
    };
  }, [stationId]);

  return tideTableFor(held, stationId);
}
