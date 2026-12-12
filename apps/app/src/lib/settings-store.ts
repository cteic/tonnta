import { useSyncExternalStore } from 'react';

import { Platform } from 'react-native';

import { File, Paths } from 'expo-file-system';

import type { AppSettings } from './settings';
import { DEFAULT_SETTINGS, parseSettings } from './settings';

/**
 * Settings live in one small JSON file in the app's documents folder, so they
 * survive restarts and leave with the app when it is deleted. The web build
 * keeps them in memory only.
 */

let current: AppSettings = DEFAULT_SETTINGS;
let loaded = false;
const listeners = new Set<() => void>();

function settingsFile(): File | undefined {
  if (Platform.OS === 'web') return undefined;
  return new File(Paths.document, 'settings.json');
}

function load(): void {
  loaded = true;
  try {
    const file = settingsFile();
    if (file?.exists !== true) return;
    current = parseSettings(JSON.parse(file.textSync()));
  } catch {
    // A missing or unreadable file means the defaults; never block the app on it.
    current = DEFAULT_SETTINGS;
  }
}

function snapshot(): AppSettings {
  if (!loaded) load();
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Change one or more settings, tell every screen, then save. */
export function updateSettings(patch: Partial<AppSettings>): void {
  current = { ...snapshot(), ...patch };
  for (const listener of listeners) listener();
  try {
    settingsFile()?.writeSync(JSON.stringify(current));
  } catch {
    // The choice still applies for this session if the save fails.
  }
}

export function useSettings(): AppSettings {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
