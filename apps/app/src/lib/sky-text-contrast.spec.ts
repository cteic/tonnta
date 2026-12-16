import { describe, expect, it } from 'vitest';

import { skyTextBackdrop, skyVeil, solarScene } from '@tonnta/data';
import type { SolarScene, VeilStop } from '@tonnta/data';

type Rgb = readonly [number, number, number];

function toRgb(hex: string): Rgb {
  const channel = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16);
  return [channel(1), channel(3), channel(5)];
}

function mix(under: Rgb, over: Rgb, share: number): Rgb {
  return [
    under[0] + (over[0] - under[0]) * share,
    under[1] + (over[1] - under[1]) * share,
    under[2] + (over[2] - under[2]) * share,
  ];
}

/** Text as it lands on what is behind it, for a hex or a see-through rgba colour. */
function textOver(colour: string, behind: Rgb): Rgb {
  if (colour.startsWith('#')) return toRgb(colour);
  const [red, green, blue, share] = (colour.match(/[\d.]+/g) ?? []).map(Number);
  if (red === undefined || green === undefined || blue === undefined || share === undefined) {
    throw new Error(`Unreadable colour ${colour}`);
  }
  return mix(behind, [red, green, blue], share);
}

function luminance(colour: Rgb): number {
  const linear = (value: number) => {
    const share = value / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(colour[0]) + 0.7152 * linear(colour[1]) + 0.0722 * linear(colour[2]);
}

function contrast(a: Rgb, b: Rgb): number {
  const light = Math.max(luminance(a), luminance(b));
  const dark = Math.min(luminance(a), luminance(b));
  return (light + 0.05) / (dark + 0.05);
}

function skyAt(scene: SolarScene, height: number): Rgb {
  const last = scene.skyStops.length - 1;
  const index = Math.min(last - 1, Math.floor(height * last));
  const from = scene.skyStops[index];
  const to = scene.skyStops[index + 1];
  if (from === undefined || to === undefined) throw new Error('Sky stop missing');
  return mix(toRgb(from), toRgb(to), height * last - index);
}

function scenes(): SolarScene[] {
  const found = new Map<string, SolarScene>();
  for (const day of ['2026-06-21', '2026-12-21']) {
    for (let minute = 0; minute < 1440; minute += 10) {
      const at = new Date(Date.parse(`${day}T00:00:00Z`) + minute * 60_000);
      const scene = solarScene(at, 53.487, -6.107);
      if (!found.has(scene.phase)) found.set(scene.phase, scene);
    }
  }
  return [...found.values()];
}

type Sky = Parameters<typeof skyVeil>[0];

function veilOver(under: Rgb, veil: VeilStop[], height: number): Rgb {
  const next = veil.findIndex((stop) => stop.offset >= height);
  const to = veil[Math.max(next, 0)] ?? veil[veil.length - 1];
  const from = veil[Math.max(next - 1, 0)] ?? to;
  if (from === undefined || to === undefined) return under;
  const span = to.offset - from.offset;
  const share = span === 0 ? 0 : Math.min(1, Math.max(0, (height - from.offset) / span));
  const colour = mix(toRgb(from.colour), toRgb(to.colour), share);
  return mix(under, colour, from.opacity + (to.opacity - from.opacity) * share);
}

function lowestContrast(scene: SolarScene, sky: Sky): number {
  const veil = skyVeil(sky, scene.disc === 'moon');
  const backdrop = skyTextBackdrop(scene, veil.length > 0);
  let lowest = Number.POSITIVE_INFINITY;
  for (let step = 0; step <= 100; step += 1) {
    const veiled = veilOver(skyAt(scene, step / 100), veil, step / 100);
    const behind = mix(veiled, toRgb(backdrop.colour), backdrop.opacity);
    for (const text of [scene.text, scene.textMuted]) {
      lowest = Math.min(lowest, contrast(textOver(text, behind), behind));
    }
  }
  return lowest;
}

describe('sky text under every sky', () => {
  it('covers every phase of the sky', () => {
    expect(
      scenes()
        .map((scene) => scene.phase)
        .sort()
    ).toEqual(['day', 'dusk', 'night', 'predawn', 'sunrise', 'sunset']);
  });

  it.each<Sky>(['clear', 'partial', 'cloud', 'fog', 'rain', 'snow', 'storm'])(
    'meets WCAG AA for small text under a %s sky in every phase',
    (sky) => {
      for (const scene of scenes()) expect(lowestContrast(scene, sky)).toBeGreaterThanOrEqual(4.5);
    }
  );
});
