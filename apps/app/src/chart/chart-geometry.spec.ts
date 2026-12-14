import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { SurfChartHour } from '../lib/surf-forecast';
import type { ChartBox, ChartGeometry } from './chart-geometry';
import { buildChartGeometry, hourIndexAt } from './chart-geometry';

const feature = await loadFeature('./chart-geometry.feature');

const START = Date.parse('2026-10-20T17:00:00Z');
const HOUR_MS = 60 * 60 * 1000;
const BOX: ChartBox = { width: 248, height: 168, top: 4, right: 4, bottom: 4, left: 4 };

function hourAt(index: number, overrides: Partial<SurfChartHour> = {}): SurfChartHour {
  return {
    time: new Date(START + index * HOUR_MS).toISOString(),
    waveHeightM: 0.4 + (index % 6) * 0.1,
    windSpeedKmh: 10 + index,
    daylight: index % 4 !== 0,
    ...overrides,
  };
}

const day = (): SurfChartHour[] => Array.from({ length: 24 }, (_, index) => hourAt(index));

describeFeature(feature, ({ Scenario }) => {
  Scenario('Each hour gets an equal slot shaded by daylight', ({ Given, When, Then, And }) => {
    let hours: SurfChartHour[] = [];
    let geometry: ChartGeometry | undefined;
    Given('24 hours of conditions', () => {
      hours = day();
    });
    When('I lay the chart out 248 points wide with 4-point margins', () => {
      geometry = buildChartGeometry(hours, BOX);
    });
    Then('there are 24 bands, each 10 points wide', () => {
      expect(geometry?.bands).toHaveLength(24);
      expect(geometry?.bands.every((band) => band.width === 10)).toBe(true);
      expect(geometry?.bands[1]?.x).toBe(14);
    });
    And("each band carries its hour's daylight", () => {
      expect(geometry?.bands.map((band) => band.daylight)).toEqual(
        hours.map((hour) => hour.daylight)
      );
    });
  });

  Scenario(
    'The wave axis rounds up to the next half metre, never below a metre',
    ({ Given, When, Then, And }) => {
      let hours: SurfChartHour[] = [];
      let geometry: ChartGeometry | undefined;
      Given('hours whose biggest wave is 1.3m', () => {
        hours = [hourAt(0, { waveHeightM: 0.6 }), hourAt(1, { waveHeightM: 1.3 })];
      });
      When('I lay the chart out 248 points wide with 4-point margins', () => {
        geometry = buildChartGeometry(hours, BOX);
      });
      Then('the wave axis tops out at 1.5m', () => {
        expect(geometry?.waveMaxM).toBe(1.5);
      });
      And('on a flat day the wave axis tops out at 1m', () => {
        const flat = buildChartGeometry([hourAt(0, { waveHeightM: 0.1 })], BOX);
        expect(flat.waveMaxM).toBe(1);
        expect(flat.windMaxKmh).toBe(30);
      });
    }
  );

  Scenario('Ticks mark every sixth hour', ({ Given, When, Then }) => {
    let hours: SurfChartHour[] = [];
    let geometry: ChartGeometry | undefined;
    Given('24 hours of conditions', () => {
      hours = day();
    });
    When('I lay the chart out 248 points wide with 4-point margins', () => {
      geometry = buildChartGeometry(hours, BOX);
    });
    Then('there are ticks at hours 0, 6, 12 and 18', () => {
      expect(geometry?.ticks.map((tick) => tick.time)).toEqual(
        [0, 6, 12, 18].map((index) => hours[index]?.time)
      );
      expect(geometry?.ticks[0]?.x).toBe(9);
    });
  });

  Scenario('A finger anywhere in a slot selects that hour', ({ Given, Then }) => {
    let count = 0;
    Given('24 hours of conditions', () => {
      count = day().length;
    });
    Then('x 3 selects hour 0, x 125 selects hour 12 and x 400 selects hour 23', () => {
      expect(hourIndexAt(3, count, BOX)).toBe(0);
      expect(hourIndexAt(125, count, BOX)).toBe(12);
      expect(hourIndexAt(400, count, BOX)).toBe(23);
    });
  });
});
