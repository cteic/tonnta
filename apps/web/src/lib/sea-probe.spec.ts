import { describe, expect, it } from 'vitest';

import { moveProbe } from './sea-probe';

const BOX = { width: 390, height: 486 };

describe('Moving the sea reading point by keyboard', () => {
  it('moves 10 map units for an arrow key and 30 with Shift', () => {
    const from = { x: 100, y: 200 };
    expect(moveProbe(from, 'ArrowRight', false, BOX)).toEqual({ x: 110, y: 200 });
    expect(moveProbe(from, 'ArrowLeft', false, BOX)).toEqual({ x: 90, y: 200 });
    expect(moveProbe(from, 'ArrowUp', false, BOX)).toEqual({ x: 100, y: 190 });
    expect(moveProbe(from, 'ArrowDown', true, BOX)).toEqual({ x: 100, y: 230 });
  });

  it('stops at the edges of the map', () => {
    expect(moveProbe({ x: 4, y: 3 }, 'ArrowLeft', false, BOX)).toEqual({ x: 0, y: 3 });
    expect(moveProbe({ x: 4, y: 3 }, 'ArrowUp', true, BOX)).toEqual({ x: 4, y: 0 });
    expect(moveProbe({ x: 385, y: 480 }, 'ArrowRight', true, BOX)).toEqual({ x: 390, y: 480 });
    expect(moveProbe({ x: 385, y: 480 }, 'ArrowDown', false, BOX)).toEqual({ x: 385, y: 486 });
  });

  it('starts from the middle of the map when no point is set', () => {
    expect(moveProbe(undefined, 'ArrowRight', false, BOX)).toEqual({ x: 205, y: 243 });
  });

  it('leaves every other key alone', () => {
    expect(moveProbe({ x: 1, y: 1 }, 'Enter', false, BOX)).toBeUndefined();
    expect(moveProbe({ x: 1, y: 1 }, 'Tab', true, BOX)).toBeUndefined();
  });
});
