import { afterEach, describe, expect, it } from 'vitest';

import { solarScene } from '@tonnta/data';

import { nextMoonClock, pinnedSkyClock, pinSkyClock, skyFromUrl } from './e2e-clock';

const DONABATE = { latitude: 53.487, longitude: -6.107 };

function discAt(at: number): 'sun' | 'moon' {
  return solarScene(new Date(at), DONABATE.latitude, DONABATE.longitude).disc;
}

describe('nextMoonClock', () => {
  it('moves a midsummer noon forward to the first moment the sky draws the moon', () => {
    const noon = Date.parse('2026-06-21T12:00:00Z');
    const at = nextMoonClock(noon, DONABATE.latitude, DONABATE.longitude);

    expect(at).toBeGreaterThan(noon);
    expect(at - noon).toBeLessThan(86_400_000);
    expect(discAt(at)).toBe('moon');
    expect(discAt(at - 15 * 60_000)).toBe('sun');
  });

  it('keeps a winter midnight as it is, because the moon is already up', () => {
    const midnight = Date.parse('2026-12-08T23:30:00Z');

    expect(nextMoonClock(midnight, DONABATE.latitude, DONABATE.longitude)).toBe(midnight);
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
