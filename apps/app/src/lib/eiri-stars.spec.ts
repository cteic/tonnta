import { describe, expect, it } from 'vitest';

import { placeStars, twinkleLevels } from './eiri-stars';

describe('placeStars', () => {
  it('shows every star at full brightness at night', () => {
    const stars = placeStars('night', 400, 300);

    expect(stars).toHaveLength(9);
    expect(stars.every((star) => star.peak === 0.9)).toBe(true);
  });

  it('shows fewer, dimmer stars outside full night', () => {
    const stars = placeStars('dusk', 400, 300);

    expect(stars).toHaveLength(4);
    expect(stars.every((star) => star.peak === 0.5)).toBe(true);
  });

  it('places every star inside the sky it is given', () => {
    for (const star of placeStars('night', 400, 300)) {
      expect(star.left).toBeGreaterThanOrEqual(0);
      expect(star.left + star.size).toBeLessThanOrEqual(400);
      expect(star.top).toBeGreaterThanOrEqual(0);
      expect(star.top + star.size).toBeLessThanOrEqual(300);
    }
  });

  it('keeps stars clear of the middle band where the words sit', () => {
    for (const star of placeStars('night', 400, 300)) {
      const y = star.top / 300;
      expect(y < 0.1 || y > 0.7).toBe(true);
    }
  });

  it('gives each star its own key', () => {
    const keys = placeStars('night', 400, 300).map((star) => star.key);

    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('twinkleLevels', () => {
  it('rests between dim and bright, below the peak', () => {
    const levels = twinkleLevels(0.9);

    expect(levels.bright).toBe(0.9);
    expect(levels.dim).toBeLessThan(levels.rest);
    expect(levels.rest).toBeLessThan(levels.bright);
  });
});
