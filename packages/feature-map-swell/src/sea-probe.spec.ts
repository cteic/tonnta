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

  it('stops a marker ring short of the edges of the map', () => {
    expect(moveProbe({ x: 12, y: 11 }, 'ArrowLeft', false, BOX)).toEqual({ x: 8, y: 11 });
    expect(moveProbe({ x: 12, y: 11 }, 'ArrowUp', true, BOX)).toEqual({ x: 12, y: 8 });
    expect(moveProbe({ x: 375, y: 470 }, 'ArrowRight', true, BOX)).toEqual({ x: 382, y: 470 });
    expect(moveProbe({ x: 375, y: 470 }, 'ArrowDown', false, BOX)).toEqual({ x: 375, y: 478 });
  });

  it('starts in open water west of the island when no point is set', () => {
    expect(moveProbe(undefined, 'ArrowRight', false, BOX)).toEqual({ x: 58.75, y: 243 });
  });

  it('leaves every other key alone', () => {
    expect(moveProbe({ x: 1, y: 1 }, 'Enter', false, BOX)).toBeUndefined();
    expect(moveProbe({ x: 1, y: 1 }, 'Tab', true, BOX)).toBeUndefined();
  });
});
