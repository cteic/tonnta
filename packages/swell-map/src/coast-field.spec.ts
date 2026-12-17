import { describe, expect, it } from 'vitest';

import { COAST_BAND_FLOORS_M, coastCrests, readSea, seaBandShapes, seaField } from './coast-field';
import type { FlatMapBox } from './coast-field';
import { decodeTile } from './decode';
import { sampleFrameBytes, sampleManifest } from './sample-run';
import { frameBytes, smallManifest } from './testing';

/** Red, green and blue bytes for a height, period and bearing on the test scale. */
function sea(heightM: number, periodS: number, fromDeg: number): [number, number, number, number] {
  return [
    Math.round(heightM / 0.05),
    Math.round(periodS / 0.1),
    Math.round(fromDeg / (360 / 254)),
    255,
  ];
}

const LAND: [number, number, number, number] = [0, 0, 0, 0];
const manifest = smallManifest({ tiles: ['swell1'] });
/** The 3 x 2 test grid drawn 100 units per degree: 50 wide, 25 high. */
const box: FlatMapBox = {
  lonWest: -7,
  latNorth: 54,
  unitsPerDegLon: 100,
  unitsPerDegLat: 100,
  width: 50,
  height: 25,
};

function fieldOf(pixels: [number, number, number, number][]) {
  return seaField(decodeTile(frameBytes(pixels), manifest, 'swell1'));
}

describe('The sea under the Ireland map', () => {
  it('gives land beside the sea the sea reading, so the coast has no hole', () => {
    const field = fieldOf([sea(2, 10, 270), LAND, LAND, sea(2, 10, 270), LAND, LAND]);
    const reading = readSea(field, manifest, -6.75, 54);
    expect(reading?.heightM).toBeCloseTo(2, 1);
    expect(reading?.periodS).toBeCloseTo(10, 1);
  });

  it('gives no reading where no sea is near', () => {
    const field = seaField(
      decodeTile(frameBytes([LAND, LAND, LAND, LAND, LAND, LAND]), manifest, 'swell1')
    );
    expect(readSea(field, manifest, -6.75, 53.9)).toBeUndefined();
  });

  it('gives no reading outside the grid', () => {
    const field = fieldOf(new Array(6).fill(sea(1, 8, 200)));
    expect(readSea(field, manifest, -9, 54)).toBeUndefined();
    expect(readSea(field, manifest, -6.75, 50)).toBeUndefined();
  });

  it('blends height between grid points', () => {
    const field = fieldOf([
      sea(1, 8, 270),
      sea(3, 8, 270),
      sea(3, 8, 270),
      sea(1, 8, 270),
      sea(3, 8, 270),
      sea(3, 8, 270),
    ]);
    expect(readSea(field, manifest, -6.875, 53.9)?.heightM).toBeCloseTo(2, 1);
  });

  it('blends bearings either side of north to north, not south', () => {
    const field = fieldOf([
      sea(1, 8, 350),
      sea(1, 8, 10),
      sea(1, 8, 10),
      sea(1, 8, 350),
      sea(1, 8, 10),
      sea(1, 8, 10),
    ]);
    const from = readSea(field, manifest, -6.875, 53.9)?.fromDeg ?? 180;
    expect(Math.min(from, 360 - from)).toBeLessThan(3);
  });

  it('draws a band only where the water is at least that tall', () => {
    const field = fieldOf(new Array(6).fill(sea(1.2, 9, 250)));
    const shapes = seaBandShapes(field, manifest, box);
    expect(shapes.map((shape) => shape.floorM)).toEqual([...COAST_BAND_FLOORS_M]);
    expect(shapes[0]?.path).not.toBe('');
    expect(shapes[1]?.path).not.toBe('');
    expect(shapes[2]?.path).toBe('');
    expect(shapes[5]?.path).toBe('');
  });

  it('places a band edge between a calm point and a tall one', () => {
    const field = fieldOf([
      sea(0, 8, 270),
      sea(2, 8, 270),
      sea(2, 8, 270),
      sea(0, 8, 270),
      sea(2, 8, 270),
      sea(2, 8, 270),
    ]);
    const edge = seaBandShapes(field, manifest, box, 25)[1]?.path ?? '';
    expect(edge).toContain('M12.5 0');
  });

  it.each([
    ['top right and bottom left', [1, 2.5, 1, 1.8, 0.5, 1]],
    ['top left and bottom right', [2.5, 1, 1, 0.5, 1.8, 1]],
  ])('keeps lower water between tall corners at %s out of the band', (_, heightsM) => {
    const field = fieldOf(heightsM.map((heightM) => sea(heightM, 8, 270)));
    const band = seaBandShapes(field, manifest, box, 25).find(({ floorM }) => floorM === 1.5);
    const polygons = (band?.path ?? '')
      .split('M')
      .filter(Boolean)
      .map((part) =>
        part
          .replace('z', '')
          .split('L')
          .map((point) => point.split(' ').map(Number))
      );
    const covers = (px: number, py: number) =>
      polygons.some((points) => {
        let within = false;
        points.forEach(([x = 0, y = 0], index) => {
          const [toX = 0, toY = 0] = points[(index + 1) % points.length] ?? [];
          if (y > py !== toY > py && px < ((toX - x) * (py - y)) / (toY - y) + x) within = !within;
        });
        return within;
      });
    expect(covers(12.5, 12.5)).toBe(false);
    const firstIsTall = heightsM[0] === 2.5;
    expect(covers(firstIsTall ? 1 : 24, 1)).toBe(true);
    expect(covers(firstIsTall ? 24 : 1, 24)).toBe(true);
  });

  it('turns crests to face the way the swell travels and leaves calm water bare', () => {
    const west = fieldOf(new Array(6).fill(sea(2, 12, 270)));
    const crests = coastCrests(west, manifest, box, 10);
    expect(crests.length).toBeGreaterThan(0);
    expect(crests.every((crest) => Math.abs(crest.towardsDeg - 90) < 2)).toBe(true);
    const calm = fieldOf(new Array(6).fill(sea(0.1, 12, 270)));
    expect(coastCrests(calm, manifest, box, 10)).toEqual([]);
  });

  it('draws longer crests for longer periods', () => {
    const short = coastCrests(fieldOf(new Array(6).fill(sea(2, 5, 270))), manifest, box, 10);
    const long = coastCrests(fieldOf(new Array(6).fill(sea(2, 14, 270))), manifest, box, 10);
    expect(long[0]?.length ?? 0).toBeGreaterThan(short[0]?.length ?? 99);
  });
});

describe('The sample run', () => {
  it('says it is not a forecast and decodes on its own grid', () => {
    const sample = sampleManifest();
    expect(sample.source).toBe('Sample data, not a forecast');
    const tile = decodeTile(sampleFrameBytes(sample, 0), sample, 'swell1');
    expect(tile.state.every((state) => state === 'present')).toBe(true);
    const field = seaField(tile);
    const atlantic = readSea(field, sample, -11, 53.5)?.heightM ?? 0;
    const irishSea = readSea(field, sample, -5.5, 53.5)?.heightM ?? 99;
    expect(atlantic).toBeGreaterThan(irishSea);
  });
});
