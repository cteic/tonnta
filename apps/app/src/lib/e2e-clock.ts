import { useSyncExternalStore } from 'react';

/**
 * End-to-end tests need the day and night skies at any hour. Builds made for
 * them set EXPO_PUBLIC_E2E=1, and the link `tonnta://?sky=night` or
 * `tonnta://?sky=day` then pins the sky's clock to the next moment it draws
 * the moon or the sun. The forecast keeps the real time. Store builds never
 * set the flag, so the link does nothing there.
 */
export const E2E_BUILD = process.env.EXPO_PUBLIC_E2E === '1';

export { discForSky, nextDiscClock, skyClockFor, skyFromUrl } from '@tonnta/data';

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
