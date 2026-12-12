import { describe, expect, it } from 'vitest';

import type { TideEvent } from '@tonnta/types';

import { forecastDisplay } from './forecast-display';
import type { ForecastSnapshot } from './forecast-snapshots';

const SNAPSHOT: ForecastSnapshot = {
  schemaVersion: 2,
  id: 'fixture',
  spotId: 'donabate',
  targetHour: '2026-11-09T12:00:00.000Z',
  checkedAt: '2026-11-09T10:00:00.000Z',
  capturedAt: '2026-11-09T10:01:00.000Z',
  source: 'open-meteo',
  configuration: { latitude: 53.48, longitude: -6.11, facing: 90, timezone: 'Europe/Dublin' },
  hour: {
    time: '2026-11-09T12:00:00.000Z',
    waveHeightM: 0.64,
    wavePeriodS: 5,
    waveDirectionDeg: 80.4,
    windSpeedKmh: 10.4,
    windGustKmh: 15.6,
    windDirectionDeg: 250,
    windState: 'offshore',
    seaTempC: 12.04,
  },
};
const LOW: TideEvent = { time: '2026-11-09T09:20:00.000Z', kind: 'low', heightM: -1.71 };
const HIGH: TideEvent = { time: '2026-11-09T15:40:00.000Z', kind: 'high', heightM: 1.92 };

describe('forecast display', () => {
  it('rounds the saved values the way the diary shows them', () => {
    const display = forecastDisplay(SNAPSHOT, 'donabate');
    expect(display.waves).toMatch(/^Waves 0\.6 m open water · 5\.0 s · from \S+ \(80°\)$/);
    expect(display.wind).toMatch(/^Wind 10 km\/h, gusts 16 km\/h · from \S+ \(250°\), /);
    expect(display.seaTemp).toBe('Sea temperature 12.0°C');
  });

  it('says the sea temperature is unknown when it was not saved', () => {
    const hour = { ...SNAPSHOT.hour };
    delete hour.seaTempC;
    expect(forecastDisplay({ ...SNAPSHOT, hour }, 'donabate').seaTemp).toBe(
      'Sea temperature Unknown'
    );
  });

  it('has no tide text when no tide was saved', () => {
    expect(forecastDisplay(SNAPSHOT, 'donabate').tide).toBeUndefined();
  });

  it('lists only the tide turn that was saved on one side', () => {
    const tide = forecastDisplay(
      { ...SNAPSHOT, tide: { source: 'marine-institute', datum: 'OD Malin', next: HIGH } },
      'donabate'
    ).tide;
    expect(tide).toMatch(/^Tide \(metres relative to OD Malin\): High 1\.92 m at /);
    expect(tide).not.toContain(';');
  });

  it('lists both tide turns in order when both were saved', () => {
    const tide = forecastDisplay(
      {
        ...SNAPSHOT,
        tide: { source: 'marine-institute', datum: 'OD Malin', previous: LOW, next: HIGH },
      },
      'donabate'
    ).tide;
    expect(tide).toMatch(/: Low -1\.71 m at .+; High 1\.92 m at /);
  });
});
