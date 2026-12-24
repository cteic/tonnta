import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import type { HourlyConditions } from '@tonnta/types';

import { NO_SEA_COMPONENTS, seaComponentLines, seaFreshnessLine } from './sea-components';

const HOUR: HourlyConditions = {
  time: '2026-12-09T12:00:00Z',
  waveHeightM: 0.9,
  wavePeriodS: 6.2,
  waveDirectionDeg: 200,
  windSpeedKmh: 12,
  windGustKmh: 20,
  windDirectionDeg: 250,
  windState: 'offshore',
};

function texts(conditions: HourlyConditions | undefined): string[] {
  return seaComponentLines(conditions).map((line) => line.text);
}

describe('The selected hour names the combined sea and each part of it', () => {
  it('lists the combined sea, both swells and the wind waves on lines of their own', () => {
    const lines = seaComponentLines({
      ...HOUR,
      primarySwell: { heightM: 0.6, periodS: 9.1, directionDeg: 230 },
      secondarySwell: { heightM: 0.2, periodS: 12, directionDeg: 280 },
      windWaves: { heightM: 0.5, periodS: 3.1, directionDeg: 190 },
    });
    expect(lines).toEqual([
      { part: 'combined', text: 'Combined sea 0.9 m · 6 s · from SSW' },
      { part: 'primary', text: 'Primary 0.6 m · 9 s · from SW' },
      { part: 'secondary', text: 'Secondary 0.2 m · 12 s · from W' },
      { part: 'wind', text: 'Wind waves 0.5 m · 3 s · from S' },
    ]);
  });

  it('shows only the values that were sent and says which part is missing', () => {
    expect(
      texts({
        ...HOUR,
        primarySwell: { heightM: 0.8, directionDeg: 234 },
        windWaves: { heightM: 0.5 },
      })
    ).toEqual([
      'Combined sea 0.9 m · 6 s · from SSW',
      'Primary 0.8 m · from SW',
      'Secondary Not available',
      'Wind waves 0.5 m',
    ]);
  });

  it('says the parts are not available when the model sent only the combined sea', () => {
    expect(texts(HOUR)).toEqual(['Combined sea 0.9 m · 6 s · from SSW', NO_SEA_COMPONENTS]);
  });

  it('never fills a missing part from the combined sea', () => {
    const [, primary, secondary, wind] = texts({ ...HOUR, secondarySwell: { heightM: 0.2 } });
    expect(primary).toBe('Primary Not available');
    expect(secondary).toBe('Secondary 0.2 m');
    expect(wind).toBe('Wind waves Not available');
  });

  it('has no lines for an hour with no forecast', () => {
    expect(seaComponentLines(undefined)).toEqual([]);
  });
});

describe('The selected hour says when the forecast was read', () => {
  it('gives the read time in the beach clock', () => {
    const readAt = Date.parse('2026-07-01T10:55:00Z');
    expect(seaFreshnessLine(readAt, 'Europe/Dublin')).toBe('Model estimates read 11:55');
  });

  it('is drawn beside the parts, from the time the source was read', () => {
    const strip = readFileSync(new URL('../components/hourly-waves.tsx', import.meta.url), 'utf8');
    const screen = readFileSync(
      new URL('../components/native-surf-forecast.tsx', import.meta.url),
      'utf8'
    );
    expect(strip).toContain('seaComponentLines(selected.conditions)');
    expect(strip).toContain('{seaFreshnessLine(readAt, timezone)}');
    expect(screen).toContain('readAt={outlook.forecastReadAt}');
    expect(screen).toContain(
      'surfForecastAt(outlook.forecastHours, spot, outlook.forecastReadAt, clock)'
    );
  });
});
