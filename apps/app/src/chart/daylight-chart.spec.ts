import { describe, expect, it } from 'vitest';

import type { SurfChartHour } from '../lib/surf-forecast';
import { buildChartGeometry, nightBands } from './chart-geometry';

const hours: SurfChartHour[] = [true, true, false, false].map((daylight, i) => ({
  time: new Date(Date.UTC(2026, 11, 21, 14 + i)).toISOString(),
  waveHeightM: 0.6,
  windSpeedKmh: 12,
  daylight,
}));

describe('Daylight in the conditions chart', () => {
  it('shades the dark hours and leaves the daylight hours clear', () => {
    const geometry = buildChartGeometry(hours, {
      width: 200,
      height: 100,
      top: 4,
      left: 4,
      right: 4,
      bottom: 4,
    });
    const shaded = nightBands(geometry.bands);
    expect(shaded.map((band) => band.time)).toEqual([hours[2]?.time, hours[3]?.time]);
    expect(shaded.some((band) => band.daylight)).toBe(false);
    expect(shaded.map((band) => band.x)).toEqual([geometry.bands[2]?.x, geometry.bands[3]?.x]);
  });
});
