import { describe, expect, it } from 'vitest';

import type { HourlyConditions, TideEvent } from '@tonnta/types';

import {
  captureForecastSnapshots,
  FORECAST_STORAGE_BUDGET_BYTES,
  FORECAST_STORAGE_KEY,
  LEGACY_FORECAST_STORAGE_KEY,
  matchForecastSnapshot,
  parseForecastSnapshot,
  persistForecastSnapshots,
  readForecastSnapshots,
  tideAround,
} from './forecast-snapshots';
import type { CaptureForecastInput, LocalStorageLike } from './forecast-snapshots';

const HOUR: HourlyConditions = {
  time: '2026-11-09T12:00:00.000Z',
  waveHeightM: 0.6,
  wavePeriodS: 5,
  waveDirectionDeg: 80,
  windSpeedKmh: 10,
  windGustKmh: 15,
  windDirectionDeg: 250,
  windState: 'offshore',
  seaTempC: 12,
};
const TIDES: TideEvent[] = [
  { time: '2026-11-09T15:40:00.000Z', kind: 'high', heightM: 1.92 },
  { time: '2026-11-09T09:20:00.000Z', kind: 'low', heightM: -1.71 },
  { time: '2026-11-09T21:55:00.000Z', kind: 'low', heightM: -1.6 },
];
function input(overrides: Partial<CaptureForecastInput> = {}): CaptureForecastInput {
  return {
    spotId: 'donabate',
    checkedAt: Date.parse('2026-11-09T10:00Z'),
    capturedAt: Date.parse('2026-11-09T10:01Z'),
    hours: [HOUR],
    tides: TIDES,
    ...overrides,
  };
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

async function snapshot(overrides: Partial<CaptureForecastInput> = {}) {
  const result = (await captureForecastSnapshots(input(overrides)))[0];
  if (result === undefined) throw new Error('Missing fixture');
  return result;
}

describe('immutable saved hourly forecasts', () => {
  it('retains raw values, sources, separate timestamps and no verdict', async () => {
    const saved = await snapshot();
    expect(saved.schemaVersion).toBe(2);
    expect(saved.hour).toEqual(HOUR);
    expect(saved.source).toBe('open-meteo');
    expect(saved.checkedAt).toBe('2026-11-09T10:00:00.000Z');
    expect(saved.capturedAt).toBe('2026-11-09T10:01:00.000Z');
    expect(saved.tide).toEqual({
      source: 'marine-institute',
      datum: 'OD Malin',
      previous: { time: '2026-11-09T09:20:00.000Z', kind: 'low', heightM: -1.71 },
      next: { time: '2026-11-09T15:40:00.000Z', kind: 'high', heightM: 1.92 },
    });
    expect(saved).not.toHaveProperty('verdict');
    expect(saved).not.toHaveProperty('engineVersion');
    expect(saved.configuration).not.toHaveProperty('thresholds');
    expect(saved).not.toHaveProperty('issuedAt');
  });
  it('leaves tide out when no tide data was loaded, never a default', async () => {
    expect((await snapshot({ tides: [] })).tide).toBeUndefined();
    expect((await snapshot({ tides: undefined })).tide).toBeUndefined();
  });
  it('uses stable content identities while preserving the first capture', async () => {
    const first = await snapshot();
    const later = await snapshot({ capturedAt: Date.parse('2026-11-09T11:00Z') });
    expect(later.id).toBe(first.id);
    const storage = store();
    expect(persistForecastSnapshots(storage, [first]).ok).toBe(true);
    expect(persistForecastSnapshots(storage, [later]).ok).toBe(true);
    expect(readForecastSnapshots(storage)).toEqual({ ok: true, value: [first] });
    expect((await snapshot({ hours: [{ ...HOUR, waveHeightM: 0.7 }] })).id).not.toBe(first.id);
  });
  it('dedupes the same forecast values seen on a later source check', async () => {
    // Regression: the id used to include checkedAt, so every reload saved a duplicate.
    const first = await snapshot();
    const recheck = await snapshot({
      checkedAt: Date.parse('2026-11-09T10:30Z'),
      capturedAt: Date.parse('2026-11-09T10:31Z'),
    });
    expect(recheck.id).toBe(first.id);
    const storage = store();
    expect(persistForecastSnapshots(storage, [first]).ok).toBe(true);
    expect(persistForecastSnapshots(storage, [recheck]).ok).toBe(true);
    expect(readForecastSnapshots(storage)).toEqual({ ok: true, value: [first] });
  });
  it('still reads saved forecasts for a spot that has since been removed', async () => {
    // Regression: one record for a removed spot made the whole history unreadable.
    const saved = await snapshot();
    const removed = { ...saved, id: 'b'.repeat(64), spotId: 'removed-beach' };
    const storage = store();
    storage.setItem(FORECAST_STORAGE_KEY, JSON.stringify([saved, removed]));
    const result = readForecastSnapshots(storage);
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value.map((item) => item.spotId)).toEqual(['donabate', 'removed-beach']);
  });
  it('matches only the same beach and containing hour before the visit', async () => {
    const saved = await snapshot();
    expect(matchForecastSnapshot([saved], 'donabate', '2026-11-09T12:30Z')).toEqual(saved);
    expect(matchForecastSnapshot([saved], 'el-cotillo', '2026-11-09T12:30Z')).toBeUndefined();
    expect(matchForecastSnapshot([saved], 'donabate', '2026-11-09T13:00Z')).toBeUndefined();
    const after = await snapshot({
      checkedAt: Date.parse('2026-11-09T12:31Z'),
      capturedAt: Date.parse('2026-11-09T12:32Z'),
    });
    expect(matchForecastSnapshot([after], 'donabate', '2026-11-09T12:30Z')).toBeUndefined();
  });
  it('does not confuse later capture of older checked data with pre-visit evidence', async () => {
    const saved = await snapshot({ capturedAt: Date.parse('2026-11-09T12:40Z') });
    expect(matchForecastSnapshot([saved], 'donabate', '2026-11-09T12:30Z')).toBeUndefined();
  });
  it('surfaces storage failures without overwriting unreadable history', async () => {
    const storage = store();
    storage.setItem(FORECAST_STORAGE_KEY, 'bad json');
    expect(persistForecastSnapshots(storage, [await snapshot()]).ok).toBe(false);
    expect(storage.getItem(FORECAST_STORAGE_KEY)).toBe('bad json');
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(persistForecastSnapshots(broken, [await snapshot()]).ok).toBe(false);
  });
  it('bounds serialized history and evicts oldest records before reserving report space', async () => {
    const base = await snapshot();
    const many = Array.from({ length: 4000 }, (_, index) => ({
      ...base,
      id: index.toString(16).padStart(64, '0'),
      capturedAt: new Date(Date.parse(base.capturedAt) + index * 60_000).toISOString(),
    }));
    const storage = store();
    expect(persistForecastSnapshots(storage, many).ok).toBe(true);
    const raw = storage.getItem(FORECAST_STORAGE_KEY) ?? '';
    expect(raw.length * 2).toBeLessThanOrEqual(FORECAST_STORAGE_BUDGET_BYTES);
    const result = readForecastSnapshots(storage);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.length).toBeLessThan(many.length);
    expect(result.value[0]?.id).toBe(many.at(-1)?.id);
  });
  it('recovers from quota failures with bounded oldest eviction', async () => {
    const base = await snapshot();
    const snapshots = Array.from({ length: 6 }, (_, index) => ({
      ...base,
      id: index.toString(16).padStart(64, '0'),
      capturedAt: new Date(Date.parse(base.capturedAt) + index * 60_000).toISOString(),
    }));
    let raw: string | null = null;
    let writes = 0;
    const storage = {
      getItem: () => raw,
      setItem: (_key: string, value: string) => {
        writes += 1;
        if ((JSON.parse(value) as unknown[]).length > 2)
          throw new DOMException('Full', 'QuotaExceededError');
        raw = value;
      },
    };
    expect(persistForecastSnapshots(storage, snapshots).ok).toBe(true);
    expect(writes).toBe(3);
    const result = readForecastSnapshots(storage);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.map((item) => item.id)).toEqual([snapshots[5]?.id]);
  });
  it('does not retry denied storage access or overwrite malformed records', async () => {
    let writes = 0;
    const denied = {
      getItem: () => null,
      setItem: () => {
        writes += 1;
        throw new DOMException('Denied', 'SecurityError');
      },
    };
    expect(persistForecastSnapshots(denied, [await snapshot()]).ok).toBe(false);
    expect(writes).toBe(1);
    const storage = store();
    storage.setItem(FORECAST_STORAGE_KEY, '[{"broken":true}]');
    expect(persistForecastSnapshots(storage, [await snapshot()]).ok).toBe(false);
    expect(storage.getItem(FORECAST_STORAGE_KEY)).toBe('[{"broken":true}]');
  });
  it('rejects malformed input, non-finite numbers and impossible chronology', async () => {
    const saved = await snapshot();
    expect(
      parseForecastSnapshot({ ...saved, hour: { ...saved.hour, waveHeightM: Infinity } })
    ).toBeUndefined();
    expect(parseForecastSnapshot({ ...saved, checkedAt: '2026-11-10T12:00:00Z' })).toBeUndefined();
    expect(parseForecastSnapshot({ ...saved, configuration: undefined })).toBeUndefined();
  });
});

/** Exactly as schema 1 wrote it to localStorage, verdict and all. */
const V1_SNAPSHOT = {
  schemaVersion: 1,
  id: 'a'.repeat(64),
  spotId: 'donabate',
  targetHour: '2026-11-09T12:00:00.000Z',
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
  hour: { ...HOUR },
  verdict: { verdict: 'go', reason: 'Clean offshore lines.', board: 'longboard' },
};

describe('saved forecasts from schema 1', () => {
  it('load with their raw values and without the old verdict', () => {
    const storage = store();
    storage.setItem(LEGACY_FORECAST_STORAGE_KEY, JSON.stringify([V1_SNAPSHOT]));
    const result = readForecastSnapshots(storage);
    if (!result.ok) throw new Error(result.error);
    expect(result.value).toEqual([
      {
        schemaVersion: 2,
        id: V1_SNAPSHOT.id,
        spotId: 'donabate',
        targetHour: V1_SNAPSHOT.targetHour,
        checkedAt: V1_SNAPSHOT.checkedAt,
        capturedAt: V1_SNAPSHOT.capturedAt,
        source: 'open-meteo',
        configuration: {
          latitude: 53.4847,
          longitude: -6.1386,
          facing: 90,
          timezone: 'Europe/Dublin',
        },
        hour: HOUR,
      },
    ]);
    expect(JSON.stringify(result.value)).not.toMatch(/verdict|reason|Clean offshore|longboard/);
  });
  it('are kept, verdict and all, when new forecasts are saved', async () => {
    const storage = store();
    const stored = JSON.stringify([V1_SNAPSHOT]);
    storage.setItem(LEGACY_FORECAST_STORAGE_KEY, stored);
    const fresh = await snapshot({ capturedAt: Date.parse('2026-11-09T11:00Z') });
    expect(persistForecastSnapshots(storage, [fresh]).ok).toBe(true);
    expect(persistForecastSnapshots(storage, [await snapshot()]).ok).toBe(true);
    const result = readForecastSnapshots(storage);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.map((item) => item.id)).toEqual([fresh.id, V1_SNAPSHOT.id]);
    // The schema 1 key is never rewritten, so its stored verdict stays byte for byte.
    expect(storage.getItem(LEGACY_FORECAST_STORAGE_KEY)).toBe(stored);
    expect(storage.getItem(FORECAST_STORAGE_KEY)).not.toMatch(/verdict|Clean offshore/);
    expect(JSON.stringify(result.value)).not.toMatch(/verdict|reason|Clean offshore/);
  });
  it('do not hide new forecasts when the schema 1 history is damaged', async () => {
    const storage = store();
    storage.setItem(LEGACY_FORECAST_STORAGE_KEY, '[{"broken":true}]');
    const fresh = await snapshot();
    expect(persistForecastSnapshots(storage, [fresh]).ok).toBe(true);
    expect(storage.getItem(LEGACY_FORECAST_STORAGE_KEY)).toBe('[{"broken":true}]');
    expect(readForecastSnapshots(storage)).toEqual({ ok: true, value: [fresh] });
  });
});

describe('tide turns saved with a forecast hour', () => {
  it('keeps the turns either side of an hour inside the tide days', () => {
    expect(tideAround(TIDES, '2026-11-09T12:00:00.000Z')).toEqual({
      source: 'marine-institute',
      datum: 'OD Malin',
      previous: TIDES[1],
      next: TIDES[0],
    });
  });

  it('saves no tide for an hour days past the last loaded turn', () => {
    expect(tideAround(TIDES, '2026-11-15T12:00:00.000Z')).toBeUndefined();
  });

  it('keeps a near turn on one side at the edge of the tide days', () => {
    expect(tideAround(TIDES, '2026-11-09T23:00:00.000Z')).toEqual({
      source: 'marine-institute',
      datum: 'OD Malin',
      previous: TIDES[2],
    });
    expect(tideAround(TIDES, '2026-11-09T05:00:00.000Z')).toEqual({
      source: 'marine-institute',
      datum: 'OD Malin',
      next: TIDES[1],
    });
  });
});
