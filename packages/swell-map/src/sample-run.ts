import { ALPHA_ABSENT, ALPHA_PRESENT } from './decode';
import type { SwellMapManifest } from './manifest';

/**
 * An invented model run on the real grid, for end-to-end builds and design
 * work when no published run can be reached. It is not a forecast and must
 * never be shown without saying so.
 */
export function sampleManifest(startIso = '2026-12-15T12:00:00Z', frames = 9): SwellMapManifest {
  const start = Date.parse(startIso);
  return {
    version: 1,
    run: '2026121506',
    source: 'Sample data, not a forecast',
    grid: {
      ni: 181,
      nj: 145,
      latNorth: 66,
      latSouth: 30,
      lonWest: -40,
      lonEast: 5,
      stepDeg: 0.25,
    },
    scale: { heightM: 0.05, periodS: 0.1, directionDeg: 360 / 254 },
    tiles: ['swell1', 'windsea'],
    frames: Array.from({ length: frames }, (_, index) => ({
      validTime: new Date(start + index * 3 * 3_600_000).toISOString(),
      file: `f${String(index * 3).padStart(3, '0')}.png`,
    })),
  };
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/**
 * RGBA bytes for one frame of the sample run: a west-south-west groundswell
 * that builds through the run, shadowed in the Irish Sea, and a small
 * southerly wind sea. Every cell is sea, since the map draws its own land.
 */
export function sampleFrameBytes(
  manifest: SwellMapManifest,
  frameIndex: number
): Uint8ClampedArray {
  const { ni, nj, latNorth, lonWest, stepDeg } = manifest.grid;
  const { heightM, periodS, directionDeg } = manifest.scale;
  const cells = ni * nj;
  const bytes = new Uint8ClampedArray(cells * manifest.tiles.length * 4);
  const pulse = 0.55 + 0.45 * Math.sin((frameIndex / Math.max(1, manifest.frames.length - 1)) * 3);
  manifest.tiles.forEach((tile, tileIndex) => {
    for (let row = 0; row < nj; row += 1) {
      for (let column = 0; column < ni; column += 1) {
        const lon = lonWest + column * stepDeg;
        const lat = latNorth - row * stepDeg;
        const base = (tileIndex * cells + row * ni + column) * 4;
        const lee = 1 / (1 + Math.exp((lon + 6.6) * 1.3));
        const inIrishSea = lat > 51.9 && lat < 55.3 ? lee : Math.min(1, lee + 0.45);
        const front = 0.5 + 0.5 * Math.sin((lon + lat * 0.6 + frameIndex * 1.4) * 0.5);
        let height = (1.1 + 3.6 * pulse * (0.55 + 0.45 * front)) * (0.12 + 0.88 * inIrishSea);
        let period = 9 + 5 * pulse;
        let from = 255 - (lat - 53.5) * 6;
        if (tile === 'windsea') {
          height = 0.3 + 0.9 * (0.5 + 0.5 * Math.sin((lat - frameIndex * 0.3) * 1.1));
          period = 4.5;
          from = 190;
        }
        if (tile !== 'swell1' && tile !== 'windsea') {
          bytes[base + 3] = ALPHA_ABSENT;
          continue;
        }
        bytes[base] = clampByte(height / heightM);
        bytes[base + 1] = clampByte(period / periodS);
        bytes[base + 2] = clampByte((((from % 360) + 360) % 360) / directionDeg);
        bytes[base + 3] = ALPHA_PRESENT;
      }
    }
  });
  return bytes;
}
