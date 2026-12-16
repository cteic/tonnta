import { afterEach, describe, expect, it } from 'vitest';

import { discTopPx, HORIZON_FADE_PX, moonDrawn, solarScene } from '@tonnta/data';

import {
  discForSky,
  nextDiscClock,
  pinnedSkyClock,
  pinSkyClock,
  skyClockFor,
  skyFromUrl,
} from './e2e-clock';

const DONABATE = { latitude: 53.487, longitude: -6.107 };

function discAt(at: number): 'sun' | 'moon' {
  return solarScene(new Date(at), DONABATE.latitude, DONABATE.longitude).disc;
}

function moonDrawnAt(at: number): boolean {
  return moonDrawn(solarScene(new Date(at), DONABATE.latitude, DONABATE.longitude));
}

describe('nextDiscClock', () => {
  it('moves a midsummer noon forward to the first moment the sky draws the moon', () => {
    const noon = Date.parse('2026-06-21T12:00:00Z');
    const at = nextDiscClock(noon, DONABATE.latitude, DONABATE.longitude, 'moon');

    expect(at).toBeGreaterThan(noon);
    expect(discAt(at)).toBe('moon');
    expect(moonDrawnAt(at)).toBe(true);
    expect(moonDrawnAt(at - 15 * 60_000)).toBe(false);
  });

  it('keeps a night as it is when the moon is already drawn', () => {
    const start = Date.parse('2026-12-01T00:00:00Z');
    const drawn = nextDiscClock(start, DONABATE.latitude, DONABATE.longitude, 'moon');

    expect(nextDiscClock(drawn, DONABATE.latitude, DONABATE.longitude, 'moon')).toBe(drawn);
  });

  it('draws the moon at the pinned moment on every day of a lunar month', () => {
    const start = Date.parse('2026-12-01T12:00:00Z');
    for (let day = 0; day < 30; day += 1) {
      const from = start + day * 86_400_000;
      const at = nextDiscClock(from, DONABATE.latitude, DONABATE.longitude, 'moon');

      expect(moonDrawnAt(at)).toBe(true);
      expect(at - from).toBeLessThan(30 * 86_400_000);
    }
  });

  it('pins the moon clear of the horizon fade that would cover its face', () => {
    const start = Date.parse('2026-12-01T12:00:00Z');
    for (let day = 0; day < 30; day += 1) {
      const at = nextDiscClock(
        start + day * 86_400_000,
        DONABATE.latitude,
        DONABATE.longitude,
        'moon'
      );
      const scene = solarScene(new Date(at), DONABATE.latitude, DONABATE.longitude);

      expect(discTopPx(scene)).toBeGreaterThan(HORIZON_FADE_PX);
    }
  });
});

describe('nextDiscClock for the sun', () => {
  it('moves a winter midnight forward to the first moment the sky draws the sun', () => {
    const midnight = Date.parse('2026-12-08T23:30:00Z');
    const at = nextDiscClock(midnight, DONABATE.latitude, DONABATE.longitude, 'sun');

    expect(at).toBeGreaterThan(midnight);
    expect(discAt(at)).toBe('sun');
    expect(discAt(at - 15 * 60_000)).toBe('moon');
  });
});

describe('discForSky', () => {
  it.each([
    ['night', 'moon'],
    ['day', 'sun'],
    ['noon', undefined],
    [undefined, undefined],
  ] as const)('maps %s to %s', (sky, disc) => {
    expect(discForSky(sky)).toBe(disc);
  });
});

describe('skyClockFor', () => {
  const now = Date.parse('2026-12-08T23:30:00Z');

  it('pins a named sky to the next moment that sky is drawn', () => {
    expect(
      moonDrawnAt(skyClockFor('night', now, DONABATE.latitude, DONABATE.longitude) ?? Number.NaN)
    ).toBe(true);
    expect(discAt(skyClockFor('day', now, DONABATE.latitude, DONABATE.longitude) ?? now)).toBe(
      'sun'
    );
  });

  it('pins a UTC instant to that instant', () => {
    expect(skyClockFor('2026-12-15T08:50Z', now, DONABATE.latitude, DONABATE.longitude)).toBe(
      Date.parse('2026-12-15T08:50:00Z')
    );
  });

  it.each(['2026-12-15T08:50:00Z', '2026-12-15T08:50:00.000Z', '2028-02-29T08:50Z'])(
    'reads %s as the instant it names',
    (sky) => {
      expect(skyClockFor(sky, now, DONABATE.latitude, DONABATE.longitude)).toBe(Date.parse(sky));
    }
  );

  it.each(['2026-02-30T08:50Z', '2026-02-29T08:50Z', '2026-04-31T08:50:00.000Z'])(
    'ignores %s, a date the calendar does not have',
    (sky) => {
      expect(skyClockFor(sky, now, DONABATE.latitude, DONABATE.longitude)).toBeUndefined();
    }
  );

  it.each(['noon', '2026-12-15', '2026-13-45T99:99Z', undefined])('ignores %s', (sky) => {
    expect(skyClockFor(sky, now, DONABATE.latitude, DONABATE.longitude)).toBeUndefined();
  });
});

describe('pinSkyClock', () => {
  afterEach(() => {
    pinSkyClock(undefined);
  });

  it('pins the clock and releases it', () => {
    pinSkyClock(42);
    expect(pinnedSkyClock()).toBe(42);

    pinSkyClock(undefined);
    expect(pinnedSkyClock()).toBeUndefined();
  });
});

describe('skyFromUrl', () => {
  it.each([
    ['tonnta://?sky=night', 'night'],
    ['exp://127.0.0.1:8081/--/?sky=night', 'night'],
    ['tonnta://?spot=donabate&sky=night#top', 'night'],
    ['tonnta://?sky=n%69ght', 'night'],
    ['tonnta://?sky=%E0%A4%A', undefined],
    ['tonnta://', undefined],
    [null, undefined],
  ])('reads the sky from %s', (url, sky) => {
    expect(skyFromUrl(url)).toBe(sky);
  });
});
