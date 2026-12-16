import { createElement } from 'react';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { HourlyConditions } from '@tonnta/types';

import { ForecastComparison, SessionLogger } from '@/components/diary/session-logger';

import {
  BEACH_REPORT_STORAGE_KEY,
  createBeachReport,
  createEntry,
  DIARY_STORAGE_KEY,
  LEGACY_BEACH_REPORT_STORAGE_KEY,
  parseBeachReport,
  parseDiary,
  readBeachReports,
  removeBeachReport,
  removeLegacyEntry,
  saveBeachReport,
  serializeDiary,
  visitLocalTime,
  visitTimeCandidates,
} from './diary';
import type { BeachReportInput } from './diary';
import { captureForecastSnapshots, FORECAST_STORAGE_KEY } from './forecast-snapshots';
import type { LocalStorageLike } from './forecast-snapshots';

const VISIT: BeachReportInput = {
  spotId: 'donabate',
  observedAt: '2026-11-09T12:30:00.000Z',
  visitKind: 'checked',
  observedSurf: 'flat',
};
const NOW = new Date('2026-11-09T16:00:00Z');
function store(): LocalStorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe('private beach reports', () => {
  it('records a beach check without any forecast or surf session', () => {
    const report = createBeachReport(VISIT, [], NOW);
    expect(report.observedAt).toBe(VISIT.observedAt);
    expect(report.submittedAt).toBe(NOW.toISOString());
    expect(report.visitKind).toBe('checked');
    expect(report.forecast).toBeUndefined();
    expect(report.rating).toBeUndefined();
    expect(report.id).toMatch(/^[a-f0-9-]{36}$/);
  });
  it('keeps enjoyment separate from observed surf and optional fields', () => {
    const report = createBeachReport(
      {
        ...VISIT,
        observedSurf: 'small',
        goodEnough: true,
        rating: 'good',
        board: 'longboard',
        note: '  still fun  ',
      },
      [],
      NOW
    );
    expect(report.observedSurf).toBe('small');
    expect(report.goodEnough).toBe(true);
    expect(report.rating).toBe('good');
    expect(report.note).toBe('still fun');
  });
  it('embeds the original comparison and never rematches an unmatched report', async () => {
    const snapshots = await captureForecastSnapshots({
      spotId: 'donabate',
      checkedAt: Date.parse('2026-11-09T10:00Z'),
      capturedAt: Date.parse('2026-11-09T10:01Z'),
      hours: [
        {
          time: '2026-11-09T12:00:00Z',
          waveHeightM: 0.7,
          wavePeriodS: 5,
          waveDirectionDeg: 80,
          windSpeedKmh: 10,
          windGustKmh: 15,
          windDirectionDeg: 250,
          windState: 'offshore',
        },
      ],
    });
    const matched = createBeachReport(VISIT, snapshots, NOW);
    const unmatched = createBeachReport(VISIT, [], NOW);
    const storage = store();
    expect(saveBeachReport(storage, matched).ok).toBe(true);
    expect(saveBeachReport(storage, unmatched).ok).toBe(true);
    expect(readBeachReports(storage)).toEqual({ ok: true, value: [matched, unmatched] });
    storage.setItem(FORECAST_STORAGE_KEY, '[]');
    expect(readBeachReports(storage)).toEqual({ ok: true, value: [matched, unmatched] });
    expect(matched.forecast?.hour.waveHeightM).toBe(0.7);
    expect(matched.forecast).not.toHaveProperty('verdict');
    expect(unmatched.forecast).toBeUndefined();
    expect(parseBeachReport({ ...matched, spotId: 'el-cotillo' })?.forecast).toBeUndefined();
  });
  it('preserves legacy data without promoting it to a verified beach report', () => {
    const entry = createEntry(
      {
        spotId: 'donabate',
        rating: 'good',
        conditions: {
          waveHeightM: 0.5,
          wavePeriodS: 5,
          windSpeedKmh: 10,
          windState: 'offshore',
        },
      },
      NOW
    );
    const storage = store();
    storage.setItem(DIARY_STORAGE_KEY, serializeDiary([entry]));
    saveBeachReport(storage, createBeachReport(VISIT, [], NOW));
    expect(parseDiary(storage.getItem(DIARY_STORAGE_KEY))).toEqual([entry]);
    expect(parseBeachReport(entry)).toBeUndefined();
  });
  it('removes only the requested legacy session using the latest stored history', () => {
    const conditions = {
      waveHeightM: 0.5,
      wavePeriodS: 5,
      windSpeedKmh: 10,
      windState: 'offshore' as const,
    };
    const old = createEntry({ spotId: 'donabate', rating: 'good', conditions }, NOW);
    const other = createEntry(
      { spotId: 'donabate', rating: 'poor', conditions },
      new Date('2026-11-08T12:00Z')
    );
    const storage = store();
    storage.setItem(DIARY_STORAGE_KEY, serializeDiary([old, other]));
    const reports = [createBeachReport(VISIT, [], NOW)];
    saveBeachReport(storage, reports[0] ?? createBeachReport(VISIT, [], NOW));
    expect(removeLegacyEntry(storage, old.id)).toEqual({ ok: true, value: [other] });
    expect(parseDiary(storage.getItem(DIARY_STORAGE_KEY))).toEqual([other]);
    expect(readBeachReports(storage)).toEqual({ ok: true, value: reports });
  });
  it('never claims legacy deletion after storage failure or erases malformed history', () => {
    const storage = store();
    storage.setItem(DIARY_STORAGE_KEY, '[{"broken":true}]');
    expect(removeLegacyEntry(storage, 'missing').ok).toBe(false);
    expect(storage.getItem(DIARY_STORAGE_KEY)).toBe('[{"broken":true}]');
    const denied = {
      getItem: () => '[]',
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(removeLegacyEntry(denied, 'missing').ok).toBe(false);
  });
  it('still reads the log when one check names a spot that has since been removed', () => {
    // Regression: one check for a removed spot used to make the whole log unreadable.
    const kept = createBeachReport(VISIT, [], NOW);
    const removed = { ...createBeachReport(VISIT, [], NOW), spotId: 'removed-beach' };
    const storage = store();
    storage.setItem(BEACH_REPORT_STORAGE_KEY, JSON.stringify([kept, removed]));
    const result = readBeachReports(storage);
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value.map((entry) => entry.spotId).sort()).toEqual([
        'donabate',
        'removed-beach',
      ]);
  });
  it('rejects future visits and unknown beaches', () => {
    expect(() =>
      createBeachReport({ ...VISIT, observedAt: '2026-11-10T12:00Z' }, [], NOW)
    ).toThrow();
    expect(() => createBeachReport({ ...VISIT, spotId: 'unknown' }, [], NOW)).toThrow();
  });
  it('never reports success after write failure and leaves malformed stores unchanged', () => {
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    };
    const result = saveBeachReport(broken, createBeachReport(VISIT, [], NOW));
    expect(result.ok).toBe(false);
    const storage = store();
    storage.setItem(BEACH_REPORT_STORAGE_KEY, '[{"bad":true}]');
    expect(readBeachReports(storage).ok).toBe(false);
    expect(storage.getItem(BEACH_REPORT_STORAGE_KEY)).toBe('[{"bad":true}]');
  });
  it('offers only Irish beaches unless a saved link selects another beach', () => {
    const home = renderToStaticMarkup(createElement(SessionLogger, { spotId: 'donabate' }));
    expect(home).toContain('value="donabate"');
    expect(home).not.toContain('value="el-cotillo"');
    expect(home).not.toContain('value="corralejo"');
    const linked = renderToStaticMarkup(createElement(SessionLogger, { spotId: 'el-cotillo' }));
    expect(linked).toContain('value="el-cotillo" selected=""');
    expect(linked).not.toContain('value="corralejo"');
  });
  it('labels device-only storage and separates observed conditions from personal ratings', () => {
    const html = renderToStaticMarkup(createElement(SessionLogger, { spotId: 'el-cotillo' }));
    expect(html).toContain('What did the surf look like?');
    expect(html).toContain('Personal session rating (optional)');
    expect(html).toContain('Good enough for me?');
    expect(html).toContain('Atlantic/Canary');
    expect(html).toContain('No saved forecast for this visit');
    expect(html).toContain('Download my log');
    expect(html).not.toContain('sweet spot');
  });
});

describe('beach-local visit time', () => {
  it('round-trips winter and summer dates without using the browser timezone', () => {
    expect(visitTimeCandidates('2026-07-04T18:30', 'Europe/Dublin')).toEqual([
      '2026-07-04T17:30:00.000Z',
    ]);
    expect(visitLocalTime('2026-11-09T12:30:00Z', 'Atlantic/Canary')).toBe('2026-11-09T12:30');
  });
  it('rejects nonexistent DST times and presents both repeated-time candidates', () => {
    expect(visitTimeCandidates('2026-03-29T01:30', 'Europe/Dublin')).toEqual([]);
    expect(visitTimeCandidates('2026-10-25T01:30', 'Europe/Dublin')).toEqual([
      '2026-10-25T00:30:00.000Z',
      '2026-10-25T01:30:00.000Z',
    ]);
  });
  it('rejects invalid calendar input rather than silently normalising', () => {
    expect(visitTimeCandidates('2026-02-30T12:00', 'Europe/Dublin')).toEqual([]);
    expect(visitTimeCandidates('', 'Europe/Dublin')).toEqual([]);
  });
});

/** Stored by earlier releases: verdicts on the legacy diary and on the embedded forecast. */
const OLD_DIARY = [
  {
    id: '1720116000000-abc123',
    timestamp: '2026-07-04T18:00:00.000Z',
    spotId: 'donabate',
    conditions: {
      waveHeightM: 0.6,
      wavePeriodS: 5,
      windSpeedKmh: 12,
      windState: 'cross-off',
      seaTempC: 15,
      verdict: 'go',
    },
    rating: 'good',
    board: 'longboard',
    note: 'lovely evening glass',
  },
];
const OLD_HOUR: HourlyConditions = {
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
const OLD_REPORT = {
  schemaVersion: 2,
  id: '3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
  spotId: 'donabate',
  observedAt: '2026-11-09T12:30:00.000Z',
  submittedAt: '2026-11-09T16:00:00.000Z',
  visitKind: 'surfed',
  observedSurf: 'rideable',
  rating: 'good',
  note: 'my own words',
  forecast: {
    schemaVersion: 1,
    id: 'c'.repeat(64),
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
    hour: OLD_HOUR,
    verdict: { verdict: 'go', reason: 'Clean offshore lines.', board: 'longboard' },
  },
};

describe('migrating diary data saved with a verdict', () => {
  it('loads every old diary entry with its own data and without the verdict', () => {
    const storage = store();
    storage.setItem(DIARY_STORAGE_KEY, JSON.stringify(OLD_DIARY));
    const entries = parseDiary(storage.getItem(DIARY_STORAGE_KEY));
    expect(entries).toEqual([
      {
        id: '1720116000000-abc123',
        timestamp: '2026-07-04T18:00:00.000Z',
        spotId: 'donabate',
        conditions: {
          waveHeightM: 0.6,
          wavePeriodS: 5,
          windSpeedKmh: 12,
          windState: 'cross-off',
          seaTempC: 15,
        },
        rating: 'good',
        board: 'longboard',
        note: 'lovely evening glass',
      },
    ]);
    expect(removeLegacyEntry(storage, 'not-this-one')).toEqual({ ok: true, value: entries });
  });
  it('keeps an old beach check and its forecast values, hiding only the verdict', () => {
    const storage = store();
    storage.setItem(LEGACY_BEACH_REPORT_STORAGE_KEY, JSON.stringify([OLD_REPORT]));
    const result = readBeachReports(storage);
    if (!result.ok) throw new Error(result.error);
    const [report] = result.value;
    expect(report?.note).toBe('my own words');
    expect(report?.observedSurf).toBe('rideable');
    expect(report?.forecast?.hour).toEqual(OLD_HOUR);
    expect(report?.forecast?.id).toBe(OLD_REPORT.forecast.id);
    expect(JSON.stringify(result.value)).not.toMatch(/verdict|Clean offshore/);
    // Saving another check keeps the old one.
    expect(saveBeachReport(storage, createBeachReport(VISIT, [], NOW)).ok).toBe(true);
    const reread = readBeachReports(storage);
    expect(reread.ok && reread.value.map((entry) => entry.id)).toContain(OLD_REPORT.id);
    // The stored verdict is kept as it was, only out of sight.
    expect(storage.getItem(LEGACY_BEACH_REPORT_STORAGE_KEY)).toBe(JSON.stringify([OLD_REPORT]));
    expect(storage.getItem(BEACH_REPORT_STORAGE_KEY)).not.toMatch(/verdict|Clean offshore/);
  });
  it('does not bring back a check another tab deleted', () => {
    const storage = store();
    storage.setItem(LEGACY_BEACH_REPORT_STORAGE_KEY, JSON.stringify([OLD_REPORT]));
    const staleTab = readBeachReports(storage);
    expect(staleTab.ok && staleTab.value).toHaveLength(1);
    expect(removeBeachReport(storage, OLD_REPORT.id).ok).toBe(true);
    const saved = saveBeachReport(storage, createBeachReport(VISIT, [], NOW));
    expect(saved.ok && saved.value.map((entry) => entry.id)).not.toContain(OLD_REPORT.id);
    expect(storage.getItem(BEACH_REPORT_STORAGE_KEY)).not.toContain(OLD_REPORT.id);
    expect(storage.getItem(LEGACY_BEACH_REPORT_STORAGE_KEY)).toBe('[]');
  });
  it('deletes an old check by writing only the old key', () => {
    const values = new Map([[LEGACY_BEACH_REPORT_STORAGE_KEY, JSON.stringify([OLD_REPORT])]]);
    const full: LocalStorageLike = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        // At quota, only a write that shrinks an existing key succeeds.
        if (!values.has(key)) throw new Error('QuotaExceededError');
        values.set(key, value);
      },
    };
    expect(removeBeachReport(full, OLD_REPORT.id)).toEqual({ ok: true, value: [] });
    expect(values.has(BEACH_REPORT_STORAGE_KEY)).toBe(false);
  });
  it('shows an old saved forecast as raw values, never as advice', () => {
    const report = parseBeachReport(OLD_REPORT);
    const html = renderToStaticMarkup(
      createElement(ForecastComparison, { snapshot: report?.forecast, spotId: 'donabate' })
    );
    expect(html).toContain('Saved forecast values');
    expect(html).toContain('0.8 m');
    expect(html).toContain('gusts 15 km/h');
    expect(html).toContain('11.5°C');
    expect(html).toContain('Tide: not saved');
    expect(html).not.toMatch(/\bGO\b|verdict|assessment|Clean offshore|Rules:/i);
  });
  it('shows a new saved forecast with tide heights relative to OD Malin', async () => {
    const [snapshot] = await captureForecastSnapshots({
      spotId: 'donabate',
      checkedAt: Date.parse('2026-11-09T10:00Z'),
      capturedAt: Date.parse('2026-11-09T10:01Z'),
      hours: [OLD_HOUR],
      tides: [{ time: '2026-11-09T15:40:00.000Z', kind: 'high', heightM: 1.92 }],
    });
    const html = renderToStaticMarkup(
      createElement(ForecastComparison, { snapshot, spotId: 'donabate' })
    );
    expect(html).toContain('relative to OD Malin');
    expect(html).toContain('High 1.92 m');
    expect(html).toContain('Marine Institute');
  });
});
