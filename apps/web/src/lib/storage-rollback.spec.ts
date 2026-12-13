import { createElement } from 'react';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { getSpot, isRecord } from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';

import { ForecastComparison } from '@/components/diary/session-logger';

import {
  BEACH_REPORT_STORAGE_KEY,
  createBeachReport,
  DIARY_STORAGE_KEY,
  LEGACY_BEACH_REPORT_STORAGE_KEY,
  parseDiary,
  persistBeachReports,
  readBeachReports,
  removeLegacyEntry,
} from './diary';
import {
  captureForecastSnapshots,
  FORECAST_STORAGE_KEY,
  LEGACY_FORECAST_STORAGE_KEY,
  persistForecastSnapshots,
  readForecastSnapshots,
} from './forecast-snapshots';
import type { LocalStorageLike } from './forecast-snapshots';

/*
 * What the build before schema 2 accepted from each store, copied from its parsers on
 * dev. A record that fails these checks makes that build reject the whole forecast
 * history, skip a legacy session, or drop a beach check's comparison and later save
 * over it.
 */
const PREVIOUS_VERDICTS = ['go', 'maybe', 'flat', 'blown', 'unrated'];

function previousBuildReadsSnapshot(value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.verdict) || !isRecord(value.configuration)) return false;
  const t = value.configuration.thresholds;
  return (
    value.schemaVersion === 1 &&
    typeof value.spotId === 'string' &&
    getSpot(value.spotId) !== undefined &&
    typeof value.engineVersion === 'string' &&
    value.engineVersion.length > 0 &&
    isRecord(t) &&
    typeof t.flatBelowM === 'number' &&
    typeof t.goFromM === 'number' &&
    typeof t.maxWindKmh === 'number' &&
    typeof t.maxWindOffshoreKmh === 'number' &&
    typeof t.blownOnshoreKmh === 'number' &&
    PREVIOUS_VERDICTS.includes(String(value.verdict.verdict)) &&
    typeof value.verdict.reason === 'string'
  );
}

function previousBuildReadsSession(value: unknown): boolean {
  return (
    isRecord(value) &&
    isRecord(value.conditions) &&
    PREVIOUS_VERDICTS.includes(String(value.conditions.verdict))
  );
}

/** True when the previous build would load this check and keep its comparison. */
function previousBuildKeepsComparison(value: unknown): boolean {
  return (
    isRecord(value) &&
    value.schemaVersion === 2 &&
    typeof value.spotId === 'string' &&
    getSpot(value.spotId) !== undefined &&
    (value.forecast === undefined || previousBuildReadsSnapshot(value.forecast))
  );
}

function storedArray(storage: LocalStorageLike, key: string): unknown[] {
  const parsed: unknown = JSON.parse(storage.getItem(key) ?? '[]');
  return Array.isArray(parsed) ? parsed : [];
}

function store(): LocalStorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

const HOUR: HourlyConditions = {
  time: '2026-11-09T12:00:00.000Z',
  waveHeightM: 0.8,
  wavePeriodS: 7,
  waveDirectionDeg: 80,
  windSpeedKmh: 10,
  windGustKmh: 15,
  windDirectionDeg: 250,
  windState: 'offshore',
  seaTempC: 11.5,
};
function oldSnapshot(id: string): Record<string, unknown> {
  return {
    schemaVersion: 1,
    id: id.repeat(64),
    spotId: 'donabate',
    targetHour: HOUR.time,
    checkedAt: '2026-11-09T10:00:00.000Z',
    capturedAt: '2026-11-09T10:01:00.000Z',
    engineVersion: 'donabate-wave-angle-gust-v2',
    source: 'open-meteo',
    configuration: {
      latitude: 53.4847,
      longitude: -6.1386,
      facing: 90,
      timezone: 'Europe/Dublin',
      thresholds: {
        flatBelowM: 0.3,
        goFromM: 0.5,
        maxWindKmh: 25,
        maxWindOffshoreKmh: 35,
        blownOnshoreKmh: 30,
      },
    },
    hour: HOUR,
    verdict: { verdict: 'go', reason: 'Clean offshore lines.', board: 'longboard' },
  };
}
function oldReport(id: string, forecastId: string): Record<string, unknown> {
  return {
    schemaVersion: 2,
    id,
    spotId: 'donabate',
    observedAt: '2026-11-09T12:30:00.000Z',
    submittedAt: '2026-11-09T16:00:00.000Z',
    visitKind: 'surfed',
    observedSurf: 'rideable',
    note: 'my own words',
    forecast: oldSnapshot(forecastId),
  };
}
function oldSession(id: string): Record<string, unknown> {
  return {
    id,
    timestamp: '2026-07-04T18:00:00.000Z',
    spotId: 'donabate',
    conditions: {
      waveHeightM: 0.6,
      wavePeriodS: 5,
      windSpeedKmh: 12,
      windState: 'cross-off',
      verdict: 'go',
    },
    rating: 'good',
  };
}
const ADVICE = /\bGO\b|verdict|Clean offshore|engineVersion|thresholds/i;

describe('rolling back to the build before schema 2', () => {
  it('leaves the old forecast history readable and verdicts intact after new captures', async () => {
    const storage = store();
    const before = JSON.stringify([oldSnapshot('a'), oldSnapshot('b')]);
    storage.setItem(LEGACY_FORECAST_STORAGE_KEY, before);
    const fresh = await captureForecastSnapshots({
      spotId: 'donabate',
      checkedAt: Date.parse('2026-11-09T11:00Z'),
      capturedAt: Date.parse('2026-11-09T11:01Z'),
      hours: [HOUR],
    });
    expect(persistForecastSnapshots(storage, fresh).ok).toBe(true);

    expect(storage.getItem(LEGACY_FORECAST_STORAGE_KEY)).toBe(before);
    expect(
      storedArray(storage, LEGACY_FORECAST_STORAGE_KEY).every(previousBuildReadsSnapshot)
    ).toBe(true);
    expect(storage.getItem(FORECAST_STORAGE_KEY)).not.toMatch(ADVICE);
    const read = readForecastSnapshots(storage);
    expect(read.ok && read.value).toHaveLength(3);
    expect(JSON.stringify(read)).not.toMatch(ADVICE);
  });

  it('keeps every other legacy session readable, verdict included, after one is deleted', () => {
    const storage = store();
    storage.setItem(
      DIARY_STORAGE_KEY,
      JSON.stringify([oldSession('keep-1'), oldSession('drop'), oldSession('keep-2')])
    );
    const result = removeLegacyEntry(storage, 'drop');
    expect(result.ok && result.value.map((entry) => entry.id).sort()).toEqual(['keep-1', 'keep-2']);
    expect(JSON.stringify(result)).not.toMatch(ADVICE);

    const stored = storedArray(storage, DIARY_STORAGE_KEY);
    expect(stored).toEqual([oldSession('keep-1'), oldSession('keep-2')]);
    expect(stored.every(previousBuildReadsSession)).toBe(true);
    expect(parseDiary(storage.getItem(DIARY_STORAGE_KEY))).toHaveLength(2);
  });

  it('keeps old comparisons when a check is saved or another one is deleted', async () => {
    const first = oldReport('3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', 'c');
    const second = oldReport('4f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', 'd');
    const storage = store();
    storage.setItem(LEGACY_BEACH_REPORT_STORAGE_KEY, JSON.stringify([first, second]));
    const [snapshot] = await captureForecastSnapshots({
      spotId: 'donabate',
      checkedAt: Date.parse('2026-11-09T10:00Z'),
      capturedAt: Date.parse('2026-11-09T10:01Z'),
      hours: [HOUR],
    });

    const read = readBeachReports(storage);
    if (!read.ok) throw new Error(read.error);
    const fresh = createBeachReport(
      {
        spotId: 'donabate',
        observedAt: '2026-11-09T12:40:00.000Z',
        visitKind: 'checked',
        observedSurf: 'small',
      },
      snapshot === undefined ? [] : [snapshot],
      new Date('2026-11-09T16:00Z')
    );
    expect(persistBeachReports(storage, [fresh, ...read.value]).ok).toBe(true);
    expect(storage.getItem(LEGACY_BEACH_REPORT_STORAGE_KEY)).toBe(JSON.stringify([first, second]));

    const afterSave = readBeachReports(storage);
    if (!afterSave.ok) throw new Error(afterSave.error);
    const remaining = afterSave.value.filter((entry) => entry.id !== second.id);
    expect(persistBeachReports(storage, remaining).ok).toBe(true);

    // The earlier build sees only the old key: the untouched check, comparison and verdict.
    const legacy = storedArray(storage, LEGACY_BEACH_REPORT_STORAGE_KEY);
    expect(legacy).toEqual([first]);
    expect(legacy.every(previousBuildKeepsComparison)).toBe(true);
    // The new check and its raw comparison are under a key the earlier build never writes.
    const current = storedArray(storage, BEACH_REPORT_STORAGE_KEY);
    expect(current.map((record) => isRecord(record) && record.id)).toEqual([fresh.id]);
    expect(storage.getItem(BEACH_REPORT_STORAGE_KEY)).not.toMatch(ADVICE);

    const final = readBeachReports(storage);
    if (!final.ok) throw new Error(final.error);
    expect(final.value.map((entry) => entry.id).sort()).toEqual([first.id, fresh.id].sort());
    expect(JSON.stringify(final.value)).not.toMatch(ADVICE);
    for (const entry of final.value) {
      const html = renderToStaticMarkup(
        createElement(ForecastComparison, { snapshot: entry.forecast, spotId: entry.spotId })
      );
      expect(html).toContain('Saved forecast values');
      expect(html).not.toMatch(ADVICE);
    }
  });
});
