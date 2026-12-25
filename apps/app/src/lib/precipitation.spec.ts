import { describe, expect, it } from 'vitest';

import { PRECIPITATION_MARKS, precipitationMarks } from './precipitation';

describe('Rain and snow marks', () => {
  it('places every mark in the sky, the same on each draw', () => {
    const marks = precipitationMarks(360, 240);
    expect(marks).toHaveLength(PRECIPITATION_MARKS);
    expect(marks).toEqual(precipitationMarks(360, 240));
    for (const { x, y } of marks) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(360);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(240);
    }
  });

  it('keeps the first marks where the sky has always drawn them', () => {
    expect(precipitationMarks(100, 100).slice(0, 4)).toEqual([
      { x: 0, y: 0 },
      { x: 37, y: 17 },
      { x: 74, y: 34 },
      { x: 10, y: 51 },
    ]);
  });

  it('scales with the sky', () => {
    const small = precipitationMarks(100, 100)[5];
    expect(precipitationMarks(200, 300)[5]).toEqual({
      x: (small?.x ?? 0) * 2,
      y: (small?.y ?? 0) * 3,
    });
  });
});
