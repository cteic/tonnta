import { useEffect, useState } from 'react';

import { AppState } from 'react-native';

import type { SpotOutlook } from './conditions';
import { loadSpotOutlook } from './conditions';

export type OutlookState =
  | { status: 'loading'; previous?: SpotOutlook }
  | { status: 'ready'; outlook: SpotOutlook }
  | { status: 'error'; message: string; previous?: SpotOutlook };

/** Refresh while foregrounded and on return; stale results from a previous spot are dropped. */
export function useSpotOutlook(spotId: string): OutlookState {
  const [state, setState] = useState<OutlookState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let loading = false;
    let previous: SpotOutlook | undefined;
    const refresh = async () => {
      if (loading || cancelled) return;
      loading = true;
      setState(previous === undefined ? { status: 'loading' } : { status: 'loading', previous });
      try {
        const outlook = await loadSpotOutlook(spotId);
        if (!cancelled) {
          previous = outlook;
          setState({ status: 'ready', outlook });
        }
      } catch (error: unknown) {
        if (!cancelled) {
          const message =
            error instanceof Error ? error.message : 'The forecast is unavailable right now.';
          setState(
            previous === undefined
              ? { status: 'error', message }
              : { status: 'error', message, previous }
          );
        }
      } finally {
        loading = false;
      }
    };
    void refresh();
    const refreshIfDue = () => {
      if (Date.now() - (previous?.loadedAt ?? 0) >= 15 * 60_000) void refresh();
    };
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refreshIfDue();
    }, 60_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshIfDue();
    });
    return () => {
      cancelled = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [spotId]);

  return state;
}
