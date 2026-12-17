import { describe, expect, it } from 'vitest';

import { upcomingTides } from './surf-facts';

describe('Upcoming tides from a longer series', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const tideAt = (time: string) => ({ time, kind: 'high' as const, heightM: 1 });

  it('drops tides that have passed and those beyond three days', () => {
    const series = [
      tideAt('2026-12-16T11:59:00Z'),
      tideAt('2026-12-16T12:00:00Z'),
      tideAt('2026-12-19T12:00:00Z'),
      tideAt('2026-12-19T12:01:00Z'),
    ];
    expect(upcomingTides(series, now).map((tide) => tide.time)).toEqual([
      '2026-12-16T12:00:00Z',
      '2026-12-19T12:00:00Z',
    ]);
  });
});
