import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { HourlyConditions, WindState } from '@tonnta/types';

import type { SeaBand } from './sea-bands';
import {
  buoyMotion,
  driftingBands,
  SEA_BAND_DRIFT,
  SEA_BAND_HEIGHT,
  seaBandPath,
  seaBands,
  seaCrestPath,
} from './sea-bands';

const feature = await loadFeature('./sea-bands.feature');

const SAMPLE_BAND: SeaBand = {
  amplitude: 5,
  wavelength: 40,
  durationS: 10,
  opacity: 1,
  offsetY: 48,
};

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
      expect(seaBandPath(SAMPLE_BAND, 80)).toBe(
        `M0 128 q 10 -10 20 0 q 10 10 20 0 q 10 -10 20 0 q 10 10 20 0 V ${SEA_BAND_HEIGHT} H 0 Z`
      );
    });
  });
  Scenario('Every drifting layer loops seamlessly', ({ Given, When, Then }) => {
    let hours: HourlyConditions[] = [];
    let loops: ReturnType<typeof driftingBands>[] = [];
    Given('offshore swell and onshore chop', () => {
      hours = [hourOf(1, 'offshore'), hourOf(1, 'onshore')];
    });
    When('I compare the loop boundaries', () => {
      loops = hours.map(driftingBands);
    });
    Then('each layer travels whole waves at the native speed', () => {
      expect(loops).toHaveLength(2);
      loops.forEach((layers, i) => {
        const originals = seaBands(hours[i]);
        expect(layers).toHaveLength(3);
        layers.forEach((layer, j) => {
          const band = originals[j];
          if (!band) throw new Error('Missing layer');
          expect(Number.isInteger(layer.travel / band.wavelength)).toBe(true);
          expect(layer.travel / layer.durationS).toBeCloseTo(SEA_BAND_DRIFT / band.durationS);
          expect(layer.path).toBe(seaBandPath(band, layer.travel * 2));
        });
      });
    });
  });
  Scenario('The buoy responds to swell', ({ Given, When, Then }) => {
    let hours: (HourlyConditions | undefined)[] = [];
    let motion: ReturnType<typeof buoyMotion>[] = [];
    Given('a calm sea, a swell and a missing hour', () => {
      hours = [hourOf(0, 'glassy'), hourOf(0.8, 'offshore'), undefined, hourOf(10, 'onshore')];
    });
    When('I compare buoy motion', () => {
      motion = hours.map(buoyMotion);
    });
    Then('swell drives a bounded bob and missing readings stay still', () => {
      expect(motion[0]?.duration).toBe(0);
      expect(motion[1]?.duration).toBe(8000);
      expect(motion[1]?.lift).toBeCloseTo(2.4);
      expect(motion[2]?.lift).toBe(0);
      expect(motion[3]?.lift).toBe(4);
      expect(buoyMotion({ waveHeightM: 1, wavePeriodS: 12 }).duration).toBe(12000);
    });
  });
  Scenario('Foam rides the crests of the nearer waves', ({ Given, When, Then }) => {
    let hour: HourlyConditions | undefined;
    let layers: ReturnType<typeof driftingBands> = [];
    Given('a 1.0 m sea with offshore wind', () => {
      hour = hourOf(1, 'offshore');
    });
    When('I draw the drifting layers', () => {
      layers = driftingBands(hour);
    });
    Then('the two nearer layers carry one foam sliver per wave on their crests', () => {
      expect(layers.map((layer) => layer.crestOpacity > 0)).toEqual([false, true, true]);
      const bands = seaBands(hour);
      layers.forEach((layer, index) => {
        const band = bands[index];
        if (!band) throw new Error('Missing layer');
        expect(layer.crest).toBe(seaCrestPath(band, layer.travel * 2));
        expect(layer.crest.split('M').length - 1).toBe((layer.travel * 2) / band.wavelength);
        // Every sliver sits on the rising half of its wave, at or above the band's line.
        const heights = [...layer.crest.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((point) =>
          Number(point[2])
        );
        expect(Math.max(...heights)).toBeLessThanOrEqual(80 + band.offsetY);
        expect(Math.min(...heights)).toBeCloseTo(80 + band.offsetY - band.amplitude, 0);
      });
      const foam = [...seaCrestPath(SAMPLE_BAND, 80).matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(
        (point) => ({ x: Number(point[1]), y: Number(point[2]) })
      );
      const top = foam.reduce((best, point) => (point.y < best.y ? point : best));
      expect(Math.abs(top.x - 10)).toBeLessThanOrEqual(1);
      expect(Math.abs(top.y - 123)).toBeLessThanOrEqual(0.5);
      expect(foam.every((point) => point.x % 40 > 0 && point.x % 40 < 20)).toBe(true);
    });
  });
});
