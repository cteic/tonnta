import { describe, expect, it } from 'vitest';

import { decodeTile, sampleFrameBytes, sampleManifest, seaField } from '@tonnta/swell-map';
import type { CoastCrest } from '@tonnta/swell-map';

import { crestLayers, crestPath, restingOpacity } from './crest-layers';
import { frameKey, frameLoad } from './frame-load';
import { cssAnimation, cssKeyframes, cssMotionSheet, styleKeyframes } from './motion';
import type { MotionSpec } from './motion';
import { mapSwellScene, swellAtMapPoint, swellReadingLine } from './scene';

const spec: MotionSpec = {
  name: 'drift',
  durationMs: 6000,
  delayMs: -1500,
  frames: [
    { at: 0, translateX: -6, translateY: 0, opacity: 0 },
    { at: 0.25, translateX: -2.5, translateY: 0, opacity: 0.6 },
    { at: 1, translateX: 8, translateY: 0, opacity: 0 },
  ],
};

function crest(x: number, y: number, towardsDeg: number, heightM = 2): CoastCrest {
  return { x, y, towardsDeg, length: 14, heightM, periodS: 10 };
}

describe('A movement described once', () => {
  it('becomes CSS keyframes for the website', () => {
    expect(cssKeyframes(spec)).toBe(
      '@keyframes drift{0%{transform:translate(-6px,0px);opacity:0}25%{transform:translate(-2.5px,0px);opacity:0.6}100%{transform:translate(8px,0px);opacity:0}}'
    );
    expect(cssAnimation(spec)).toBe('drift 6000ms linear -1500ms infinite');
  });

  it('plays on the website only when motion has not been turned down', () => {
    const sheet = cssMotionSheet([spec]);
    const rule = sheet.indexOf('.drift{animation:');
    expect(rule).toBeGreaterThan(sheet.indexOf('@media (prefers-reduced-motion: no-preference){'));
  });

  it('becomes style keyframes for the app, scaled from map units to screen points', () => {
    expect(styleKeyframes(spec, 2)).toEqual({
      '0%': { transform: [{ translateX: -12 }, { translateY: 0 }], opacity: 0 },
      '25%': { transform: [{ translateX: -5 }, { translateY: 0 }], opacity: 0.6 },
      '100%': { transform: [{ translateX: 16 }, { translateY: 0 }], opacity: 0 },
    });
  });
});

describe('Crest layers', () => {
  it('draws a crest across its direction of travel', () => {
    expect(crestPath(crest(100, 100, 90))).toMatch(/^M100 93Q104\.2 100 100 107Q/);
  });

  it('groups crests by direction so a screen animates few things', () => {
    const crests = Array.from({ length: 60 }, (_, index) => crest(index * 5, index * 7, 88));
    const layers = crestLayers(crests, { directionStepDeg: 45, phases: 2 });
    expect(layers.length).toBeLessThanOrEqual(2);
    expect(layers.reduce((sum, layer) => sum + layer.crestCount, 0)).toBe(60);
  });

  it('keeps opposite directions apart', () => {
    const layers = crestLayers([crest(10, 10, 90), crest(40, 10, 270)], { phases: 1 });
    expect(layers).toHaveLength(2);
  });

  it('drifts a layer the way its swell travels and fades it in and out', () => {
    const [layer] = crestLayers([crest(10, 10, 90)], { phases: 1 });
    const frames = layer?.motion.frames ?? [];
    expect(frames[0]?.translateX).toBeLessThan(0);
    expect(frames.at(-1)?.translateX).toBeGreaterThan(0);
    expect(Math.abs(frames[0]?.translateY ?? 1)).toBeLessThan(0.001);
    expect(frames[0]?.opacity).toBe(0);
    expect(frames.at(-1)?.opacity).toBe(0);
    expect(layer === undefined ? 0 : restingOpacity(layer)).toBeGreaterThan(0.3);
  });

  it('names every layer so it can be a CSS class', () => {
    const layers = crestLayers([crest(10, 10, 20), crest(30, 60, 200), crest(90, 20, 310)]);
    expect(layers.every((layer) => /^[a-z][a-z0-9-]*$/.test(layer.motion.name))).toBe(true);
    expect(new Set(layers.map((layer) => layer.motion.name)).size).toBe(layers.length);
  });
});

describe('The sea scene for the Ireland map', () => {
  const manifest = sampleManifest();
  const field = seaField(decodeTile(sampleFrameBytes(manifest, 4), manifest, 'swell1'));

  it('holds bands and far fewer crest layers than crests', () => {
    const scene = mapSwellScene(field, manifest);
    expect(scene.bands.length).toBeGreaterThan(1);
    expect(scene.bands.every((band) => band.path !== '')).toBe(true);
    const crests = scene.crests.reduce((sum, layer) => sum + layer.crestCount, 0);
    expect(crests).toBeGreaterThan(100);
    expect(scene.crests.length).toBeLessThan(crests / 5);
  });

  it('reads the swell under a point as one plain line', () => {
    const line = swellReadingLine(swellAtMapPoint(field, manifest, { x: 20, y: 240 }));
    expect(line).toMatch(/^\d+\.\d m at \d+ s from [A-Z]{1,3}$/);
  });

  it('says so when there is nothing to read', () => {
    expect(swellReadingLine(undefined)).toBe('No swell reading here.');
    expect(swellReadingLine({ heightM: 0, periodS: 0, fromDeg: 0 })).toBe(
      'No swell of this kind here.'
    );
  });
});

describe('Swell frames on the Ireland map', () => {
  const manifest = sampleManifest();
  const first = frameKey(manifest, 0);
  const second = frameKey(manifest, 1);

  it('names a frame by its run and file, and has no name for a missing frame', () => {
    expect(first).toBe('2026121506/f000.png');
    expect(second).toBe('2026121506/f003.png');
    expect(frameKey(manifest, 99)).toBeUndefined();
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

  it('gives height, period and direction from 0.05 m up', () => {
    expect(swellReadingLine({ heightM: 0.04, periodS: 9, fromDeg: 270 })).toBe(
      'No swell of this kind here.'
    );
    expect(swellReadingLine({ heightM: 0.05, periodS: 9.4, fromDeg: 270 })).toBe(
      '0.1 m at 9 s from W'
    );
    expect(swellReadingLine({ heightM: 1.84, periodS: 11.6, fromDeg: 0 })).toBe(
      '1.8 m at 12 s from N'
    );
  });
});
