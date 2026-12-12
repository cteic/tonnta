import { Platform } from 'react-native';

import { ConditionsWidget } from './conditions-widget';
import { refreshWidgetContent } from './widget-refresh';

export const CONDITIONS_URL =
  process.env.EXPO_PUBLIC_CONDITIONS_URL ?? 'https://tonnta-worker.pete-9c4.workers.dev/conditions';

/** iOS receives expiry entries; Android receives timestamped forecast snapshots. */
export async function refreshConditionsWidget(
  now: number | (() => number) = Date.now,
  fetchImpl: typeof fetch = fetch
): Promise<boolean> {
  return refreshWidgetContent(Platform.OS, ConditionsWidget, CONDITIONS_URL, now, fetchImpl);
}
