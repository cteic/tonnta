import { describe, expect, it } from 'vitest';

import type { SwellMapManifest } from '@tonnta/swell-map';

import {
  crestShape,
  frameIndexNearest,
  frameKey,
  frameLabel,
  frameLoad,
  frameUrl,
  latestManifestUrl,
  readingLine,
  spotsOnMap,
} from './swell-map';

const MANIFEST: SwellMapManifest = {
  version: 1,
  run: '2026112706',
  source: 'NOAA GFS-Wave global.0p25',
  grid: {
    ni: 180,
    nj: 145,
    latNorth: 66,
    latSouth: 30,
    lonWest: -40,
    lonEast: 4.75,
    stepDeg: 0.25,
  },
  scale: { heightM: 0.05, periodS: 0.1, directionDeg: 360 / 254 },
  tiles: ['swell1', 'swell2', 'swell3', 'windsea'],
  frames: [
    { validTime: '2026-11-27T06:00:00Z', file: 'f000.png' },
    { validTime: '2026-11-27T09:00:00Z', file: 'f003.png' },
    { validTime: '2026-11-27T12:00:00Z', file: 'f006.png' },
  ],
};

describe('swell map URLs', () => {
  it('reads the latest manifest and run frames from the worker', () => {
    expect(latestManifestUrl('https://w.test/swell-map')).toBe(
      'https://w.test/swell-map/latest.json'
    );
    const frame = { validTime: '2026-11-27T09:00:00Z', file: 'f003.png' };
    expect(frameUrl(MANIFEST, frame, 'https://w.test/swell-map')).toBe(
      'https://w.test/swell-map/runs/2026112706/f003.png'
    );
  });
});

describe('frameLabel', () => {
  it('shows the valid time in Irish time', () => {
    // 1 July: Irish summer time is UTC+1.
    expect(frameLabel({ validTime: '2026-07-01T12:00:00Z', file: 'f000.png' })).toBe('Wed 13:00');
    expect(frameLabel({ validTime: '2026-11-27T12:00:00Z', file: 'f000.png' })).toBe('Fri 12:00');
  });
});

describe('frameIndexNearest', () => {
  it('opens on the frame closest to now', () => {
    expect(frameIndexNearest(MANIFEST, Date.parse('2026-11-27T10:20:00Z'))).toBe(1);
  });

  it('opens on the first frame when now is before the run', () => {
    expect(frameIndexNearest(MANIFEST, Date.parse('2026-11-26T00:00:00Z'))).toBe(0);
  });
});

describe('spotsOnMap', () => {
  it('marks Donabate and leaves out spots outside the grid', () => {
    const ids = spotsOnMap(MANIFEST).map((spot) => spot.id);
    expect(ids).toContain('donabate');
    expect(ids).not.toContain('el-cotillo');
  });
});

describe('Swell frames on the Ireland map', () => {
  const first = frameKey(MANIFEST, 0);
  const second = frameKey(MANIFEST, 1);

  it('names a frame by its run and file, and has no name for a missing frame', () => {
    expect(first).toBe('2026112706/f000.png');
    expect(second).toBe('2026112706/f003.png');
    expect(frameKey(MANIFEST, 99)).toBeUndefined();
  });

  it('never presents an earlier frame as the selected one', () => {
    const waiting = { selected: second, loaded: first, failed: undefined, decoded: true };
    expect(frameLoad(waiting)).toBe('loading');
    expect(frameLoad({ ...waiting, loaded: second })).toBe('ready');
  });

  it('reports a failed or unreadable frame instead of an empty reading', () => {
    expect(frameLoad({ selected: second, loaded: first, failed: second, decoded: true })).toBe(
      'failed'
    );
    expect(frameLoad({ selected: second, loaded: second, failed: undefined, decoded: false })).toBe(
      'failed'
    );
    expect(frameLoad({ selected: first, loaded: first, failed: second, decoded: true })).toBe(
      'ready'
    );
  });
});

describe('Swell readings on the Ireland map', () => {
  it('says when a point has no reading or no swell of the chosen kind', () => {
    expect(readingLine(undefined)).toBe('No swell reading here.');
    expect(readingLine({ heightM: 0.04, periodS: 9, fromDeg: 270 })).toBe(
      'No swell of this kind here.'
    );
  });

  it('gives height, period and direction from 0.05 m up', () => {
    expect(readingLine({ heightM: 0.05, periodS: 9.4, fromDeg: 270 })).toBe('0.1 m at 9 s from W');
    expect(readingLine({ heightM: 1.84, periodS: 11.6, fromDeg: 0 })).toBe('1.8 m at 12 s from N');
  });

  it('draws a crest across its travel, slower and stronger for a longer, taller swell', () => {
    const crest = { x: 40, y: 60, towardsDeg: 89.6, length: 10, heightM: 2, periodS: 10 };
    const shape = crestShape(crest, 0);
    expect(shape.transform).toBe('translate(40 60) rotate(90)');
    expect(shape.path).toBe('M-5 0Q0 -3.0 5 0Q0 -1.4 -5 0z');
    expect(shape.style).toEqual({
      '--crest-time': '6.3s',
      '--crest-delay': '0.00s',
      '--crest-opacity': '0.58',
    });
    expect(crestShape({ ...crest, heightM: 9 }, 0).style['--crest-opacity']).toBe('0.85');
  });
});
