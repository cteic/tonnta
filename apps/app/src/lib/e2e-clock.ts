import { useSyncExternalStore } from 'react';

import { solarScene } from '@tonnta/data';

/**
 * End-to-end tests need the day and night skies at any hour. Builds made for
 * them set EXPO_PUBLIC_E2E=1, and the link `tonnta://?sky=night` or
 * `tonnta://?sky=day` then pins the sky's clock to the next moment it draws
 * the moon or the sun. The forecast keeps the real time. Store builds never
 * set the flag, so the link does nothing there.
 */
export const E2E_BUILD = process.env.EXPO_PUBLIC_E2E === '1';

const STEP_MS = 15 * 60_000;
const DAY_MS = 86_400_000;

/** The first moment from `now`, in 15-minute steps over a day, when the sky draws `disc`. */
export function nextDiscClock(
  now: number,
  latitude: number,
  longitude: number,
  disc: 'sun' | 'moon'
): number {
  for (let at = now; at < now + DAY_MS; at += STEP_MS) {
    if (solarScene(new Date(at), latitude, longitude).disc === disc) return at;
  }
  return now;
}

/** The disc a `sky` link value asks for, or undefined for any other value. */
export function discForSky(sky: string | undefined): 'sun' | 'moon' | undefined {
  if (sky === 'night') return 'moon';
  if (sky === 'day') return 'sun';
  return undefined;
}

/** The `sky` query value of a link, or undefined when the link has none. */
export function skyFromUrl(url: string | null): string | undefined {
  if (url === null) return undefined;
  const match = /[?&]sky=([^&#]*)/.exec(url);
  if (match?.[1] === undefined) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return undefined;
  }
}

let pinned: number | undefined;
const listeners = new Set<() => void>();

/** Pin the sky's clock to `at`, or release it with `undefined`. */
export function pinSkyClock(at: number | undefined): void {
  pinned = at;
  for (const listener of listeners) listener();
}

export function pinnedSkyClock(): number | undefined {
  return pinned;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The pinned sky clock, or undefined when the sky follows the real time. */
export function usePinnedSkyClock(): number | undefined {
  return useSyncExternalStore(subscribe, pinnedSkyClock);
}
