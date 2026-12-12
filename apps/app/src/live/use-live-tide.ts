import { useEffect, useReducer, useState } from 'react';

import { AppState } from 'react-native';

import { fetch } from 'expo/fetch';

import type { LiveStatus } from './live-connection';
import { createLiveConnection } from './live-connection';
import type { LiveTideState, SpotConnection } from './live-tide';
import { applySpotLiveMessage, connectionFor, EMPTY_LIVE_TIDE, liveTideFor } from './live-tide';

export type { LiveStatus } from './live-connection';

/** The worker's live stream. Override to point a dev build at `wrangler dev`. */
export const LIVE_URL =
  process.env.EXPO_PUBLIC_LIVE_URL ?? 'https://tonnta-worker.pete-9c4.workers.dev/live';

/**
 * Hold a live connection to the spot's tide gauge while the app is in the
 * foreground. The server closes the stream every 15 minutes and the hook
 * reconnects; failures back off exponentially up to 30 seconds.
 */
export interface LiveTide {
  state: LiveTideState;
  status: LiveStatus;
  /** When the stream last delivered anything, heartbeats included. */
  lastActivityAt?: number;
}

export function useLiveTide(spotId: string): LiveTide {
  // Readings stay tagged with their spot, so switching spot never shows the last gauge.
  const [held, dispatch] = useReducer(applySpotLiveMessage, { spotId, tide: EMPTY_LIVE_TIDE });
  const state = liveTideFor(held, spotId);
  const [heldConnection, setConnection] = useState<SpotConnection>({
    spotId,
    status: 'connecting',
  });
  const { status, lastActivityAt } = connectionFor(heldConnection, spotId);

  useEffect(() => {
    const connection = createLiveConnection({
      url: `${LIVE_URL}?spot=${encodeURIComponent(spotId)}`,
      fetchImpl: fetch,
      onMessage: (message) => {
        dispatch({ spotId, message });
      },
      onStatus: (next) => {
        setConnection((current) => ({ ...connectionFor(current, spotId), status: next }));
      },
      onActivity: (at) => {
        setConnection((current) => ({ ...connectionFor(current, spotId), lastActivityAt: at }));
      },
    });
    if (AppState.currentState === 'active') connection.resume();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        connection.resume();
      } else {
        connection.pause();
      }
    });

    return () => {
      subscription.remove();
      connection.pause();
    };
  }, [spotId]);

  const live: LiveTide = { state, status };
  if (lastActivityAt !== undefined) live.lastActivityAt = lastActivityAt;
  return live;
}
