import { describe, expect, it } from 'vitest';

import type { SurfChartHour } from '../lib/surf-forecast';
import { buildChartGeometry } from './chart-geometry';

const hours: SurfChartHour[] = [true, true, false, false].map((daylight, i) => ({
  time: new Date(Date.UTC(2026, 11, 21, 14 + i)).toISOString(),
  waveHeightM: 0.6,
  windSpeedKmh: 12,
  daylight,
}));

describe('Daylight in the conditions chart', () => {
  it('passes daylight to the bands so dark hours are shaded', () => {
    const geometry = buildChartGeometry(hours, {
      width: 200,
      height: 100,
      top: 4,
      left: 4,
      right: 4,
      bottom: 4,
    });
    expect(geometry.bands.map((band) => band.daylight)).toEqual([true, true, false, false]);
  });
});
