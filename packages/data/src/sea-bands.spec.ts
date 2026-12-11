import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { HourlyConditions, WindState } from '@tonnta/types';

import type { SeaBand } from './sea-bands';
import { SEA_BAND_HEIGHT, seaBandPath, seaBands } from './sea-bands';

const feature = await loadFeature('./sea-bands.feature');

function hourOf(waveHeightM: number, windState: WindState): HourlyConditions {
  return {
    time: '2026-11-30T10:00:00Z',
    waveHeightM,
    wavePeriodS: 8,
    waveDirectionDeg: 90,
    windSpeedKmh: 12,
    windGustKmh: 20,
    windDirectionDeg: 270,
    windState,
  };
}

function frontBand(bands: SeaBand[]): SeaBand {
  const band = bands.at(-1);
  if (band === undefined) throw new Error('no bands');
  return band;
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('A glassy sea drifts slowly in long low bands', ({ Given, When, Then, And }) => {
    let hour: HourlyConditions | undefined;
    let bands: SeaBand[] = [];
    Given('a 0.3 m sea with glassy wind', () => {
      hour = hourOf(0.3, 'glassy');
    });
    When('I compute the sea bands', () => {
      bands = seaBands(hour);
    });
    Then('there are 3 bands', () => {
      expect(bands).toHaveLength(3);
    });
    And('the front band drifts across in 32.2 seconds', () => {
      expect(frontBand(bands).durationS).toBeCloseTo(32.2);
    });
    And('the front band is 6.6 units high', () => {
      expect(frontBand(bands).amplitude).toBeCloseTo(6.6);
    });
  });

  Scenario('An onshore sea is short and fast', ({ Given, When, Then, And }) => {
    let hour: HourlyConditions | undefined;
    let bands: SeaBand[] = [];
    Given('a 1.0 m sea with onshore wind', () => {
      hour = hourOf(1, 'onshore');
    });
    When('I compute the sea bands', () => {
      bands = seaBands(hour);
    });
    Then('the front band repeats every 67.5 units', () => {
      expect(frontBand(bands).wavelength).toBeCloseTo(67.5);
    });
    And('the front band drifts across in 8.4 seconds', () => {
      expect(frontBand(bands).durationS).toBeCloseTo(8.4);
    });
  });

  Scenario('A big swell is capped', ({ Given, When, Then }) => {
    let hour: HourlyConditions | undefined;
    let bands: SeaBand[] = [];
    Given('a 3.0 m sea with offshore wind', () => {
      hour = hourOf(3, 'offshore');
    });
    When('I compute the sea bands', () => {
      bands = seaBands(hour);
    });
    Then('the front band is 26 units high', () => {
      expect(frontBand(bands).amplitude).toBe(26);
    });
  });

  Scenario('The band path closes at the bottom of its box', ({ Given, When, Then }) => {
    let hour: HourlyConditions | undefined;
    let path = '';
    Given('a 1.0 m sea with offshore wind', () => {
      hour = hourOf(1, 'offshore');
    });
    When('I draw the front band 440 units wide', () => {
      path = seaBandPath(frontBand(seaBands(hour)), 440);
    });
    Then("the path starts at the band's line and ends closed at the bottom", () => {
      expect(path.startsWith('M0 128')).toBe(true);
      expect(path.endsWith(`V ${SEA_BAND_HEIGHT} H 0 Z`)).toBe(true);
    });
  });
});
