import { describe, expect, it } from 'vitest';

import { daylightDiscOpacity, eiriLocalClock, eiriSolarScene, skyWeather } from './eiri-sky';

describe('Éirí sky rendering', () => {
  it('dims the sun when the forecast is cloudy, wet or foggy', () => {
    expect(daylightDiscOpacity(0)).toBeGreaterThan(daylightDiscOpacity(2));
    expect(daylightDiscOpacity(2)).toBeGreaterThan(daylightDiscOpacity(3));
    expect(daylightDiscOpacity(3)).toBeGreaterThan(daylightDiscOpacity(63));
    expect(daylightDiscOpacity(63)).toBeGreaterThan(daylightDiscOpacity(45));
  });

  it('uses the neutral drawing when there is no weather code', () => {
    expect(daylightDiscOpacity(undefined)).toBe(0.55);
  });
  it('only adds weather effects when the forecast supports them', () => {
    expect(skyWeather(0)).toBeUndefined();
    expect(skyWeather(undefined)).toBeUndefined();
    expect(skyWeather(4)).toBeUndefined();
    expect(skyWeather(2)).toBe('cloud');
    expect(skyWeather(3)).toBe('overcast');
    expect(skyWeather(45)).toBe('fog');
    expect(skyWeather(63)).toBe('rain');
    expect(skyWeather(97)).toBe('rain');
    expect(skyWeather(85)).toBe('snow');
  });
  it('uses daylight at Strandhill at 10:30 in December without lifting the real winter sun', () => {
    const morning = eiriSolarScene(new Date('2026-12-04T10:30:00Z'), 54.271, -8.61);
    const dawn = eiriSolarScene(new Date('2026-12-04T08:45:00Z'), 54.271, -8.61);
    expect(morning.phase).toBe('day');
    expect(morning.altitudeDeg).toBeGreaterThan(5);
    expect(morning.altitudeDeg).toBeLessThan(10);
    expect(dawn.phase).toBe('sunrise');
  });

  it('shows local Irish time in both winter and summer', () => {
    expect(eiriLocalClock(new Date('2026-12-04T10:30:00Z'), 'Europe/Dublin')).toBe('10:30');
    expect(eiriLocalClock(new Date('2026-07-04T10:30:00Z'), 'Europe/Dublin')).toBe('11:30');
  });
});
