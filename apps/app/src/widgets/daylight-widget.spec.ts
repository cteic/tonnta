import { describe, expect, it } from 'vitest';

import type { ConditionsTimeline } from './conditions-timeline';
import { toTimelineEntries } from './conditions-timeline';

// The server claims daylight here; the widget must still check the hour itself.
const timeline = (time: string, spotId = 'donabate'): ConditionsTimeline => ({
  schemaVersion: 3,
  spot: { id: spotId, name: 'Donabate' },
  generatedAt: time,
  hours: [
    {
      time,
      daylight: true,
      validUntil: new Date(Date.parse(time) + 3_600_000).toISOString(),
      waveHeightM: 0.6,
      wavePeriodS: 5,
      waveDirectionDeg: 80,
      windSpeedKmh: 12,
      windGustKmh: 16,
      windDirectionDeg: 250,
      windState: 'offshore',
    },
  ],
});

describe('Daylight in home-screen widgets', () => {
  it.each(['2026-10-22T07:00:00Z', '2026-12-21T17:00:00Z', '2026-06-21T20:00:00Z'])(
    'labels a wholly or partially dark hour dark: %s',
    (time) => {
      const props = toTimelineEntries(timeline(time))[0]?.props;
      expect(props?.status).toBe('dark');
      expect(props?.eyebrow).toBe('Dorcha · Dark');
      expect(props?.waves).toBe('0.6m @ 5s');
    }
  );

  it('shows waves and wind during a complete daylight hour', () => {
    const props = toTimelineEntries(timeline('2026-12-21T12:00:00Z'))[0]?.props;
    expect(props?.status).toBe('forecast');
    expect(props?.waves).toBe('0.6m @ 5s');
    expect(props?.wind).toBe('12km/h WSW offshore · gusts 16km/h');
  });

  it('shows nothing current when spot coordinates are unknown', () => {
    expect(toTimelineEntries(timeline('2026-12-21T12:00:00Z', 'unknown'))[0]?.props.waves).toBe(
      'Update needed'
    );
  });
});
