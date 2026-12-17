import { MIN_CREST_HEIGHT_M } from './crests';
import type { DecodedTile } from './decode';
import type { SwellMapManifest } from './manifest';

/**
 * A flat map whose x and y are straight multiples of longitude and latitude,
 * as the Ireland surf map is. Units are the map's own drawing units.
 */
export interface FlatMapBox {
  lonWest: number;
  latNorth: number;
  unitsPerDegLon: number;
  unitsPerDegLat: number;
  width: number;
  height: number;
}

/** One swell reading at a point on the sea. */
export interface SeaReading {
  heightM: number;
  periodS: number;
  /** Degrees the swell comes from, 0 = north. */
  fromDeg: number;
}

/**
 * A tile with its land cells filled in from the sea beside them, so a smooth
 * reading exists right up to the coast. The map's land shape is drawn on top.
 */
export interface SeaField {
  ni: number;
  nj: number;
  /** False where no sea cell was near enough to fill from. */
  known: boolean[];
  heightM: Float32Array;
  periodS: Float32Array;
  /** Unit vector of the bearing the swell comes from: east and north parts. */
  fromEast: Float32Array;
  fromNorth: Float32Array;
}

const RADIANS = Math.PI / 180;

/** Land within this many cells of the sea takes the sea's reading. */
export const COAST_FILL_CELLS = 4;

export function seaField(tile: DecodedTile, fillCells: number = COAST_FILL_CELLS): SeaField {
  const cells = tile.ni * tile.nj;
  const field: SeaField = {
    ni: tile.ni,
    nj: tile.nj,
    known: new Array<boolean>(cells).fill(false),
    heightM: new Float32Array(cells),
    periodS: new Float32Array(cells),
    fromEast: new Float32Array(cells),
    fromNorth: new Float32Array(cells),
  };
  for (let cell = 0; cell < cells; cell += 1) {
    const state = tile.state[cell];
    if (state === undefined || state === 'land') continue;
    field.known[cell] = true;
    if (state !== 'present') continue;
    const from = (tile.fromDeg[cell] ?? 0) * RADIANS;
    field.heightM[cell] = tile.heightM[cell] ?? 0;
    field.periodS[cell] = tile.periodS[cell] ?? 0;
    field.fromEast[cell] = Math.sin(from);
    field.fromNorth[cell] = Math.cos(from);
  }
  for (let pass = 0; pass < fillCells; pass += 1) fillOnce(field);
  return field;
}

function fillOnce(field: SeaField): void {
  const { ni, nj } = field;
  const before = field.known.slice();
  for (let row = 0; row < nj; row += 1) {
    for (let column = 0; column < ni; column += 1) {
      const cell = row * ni + column;
      if (before[cell] === true) continue;
      let count = 0;
      let height = 0;
      let period = 0;
      let east = 0;
      let north = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const x = column + dx;
          const y = row + dy;
          if (x < 0 || y < 0 || x >= ni || y >= nj) continue;
          const near = y * ni + x;
          if (before[near] !== true) continue;
          count += 1;
          height += field.heightM[near] ?? 0;
          period += field.periodS[near] ?? 0;
          east += field.fromEast[near] ?? 0;
          north += field.fromNorth[near] ?? 0;
        }
      }
      if (count === 0) continue;
      field.known[cell] = true;
      field.heightM[cell] = height / count;
      field.periodS[cell] = period / count;
      field.fromEast[cell] = east / count;
      field.fromNorth[cell] = north / count;
    }
  }
}

/** The swell at a place, blended from the four grid points around it. */
export function readSea(
  field: SeaField,
  manifest: SwellMapManifest,
  lon: number,
  lat: number
): SeaReading | undefined {
  const { lonWest, latNorth, stepDeg } = manifest.grid;
  const column = (lon - lonWest) / stepDeg;
  const row = (latNorth - lat) / stepDeg;
  if (column < 0 || row < 0 || column > field.ni - 1 || row > field.nj - 1) return undefined;
  const x0 = Math.min(Math.floor(column), field.ni - 2);
  const y0 = Math.min(Math.floor(row), field.nj - 2);
  const fx = column - x0;
  const fy = row - y0;
  let weight = 0;
  let height = 0;
  let period = 0;
  let east = 0;
  let north = 0;
  for (let dy = 0; dy <= 1; dy += 1) {
    for (let dx = 0; dx <= 1; dx += 1) {
      const cell = (y0 + dy) * field.ni + x0 + dx;
      if (field.known[cell] !== true) continue;
      const share = (dx === 0 ? 1 - fx : fx) * (dy === 0 ? 1 - fy : fy);
      weight += share;
      height += share * (field.heightM[cell] ?? 0);
      period += share * (field.periodS[cell] ?? 0);
      east += share * (field.fromEast[cell] ?? 0);
      north += share * (field.fromNorth[cell] ?? 0);
    }
  }
  if (weight < 0.25) return undefined;
  const fromDeg = (Math.atan2(east, north) / RADIANS + 360) % 360;
  return { heightM: height / weight, periodS: period / weight, fromDeg };
}

/** The swell under a point of the map, in the map's own units. */
export function readSeaAt(
  field: SeaField,
  manifest: SwellMapManifest,
  box: FlatMapBox,
  x: number,
  y: number
): SeaReading | undefined {
  return readSea(
    field,
    manifest,
    box.lonWest + x / box.unitsPerDegLon,
    box.latNorth - y / box.unitsPerDegLat
  );
}

/** Lower edge, in metres, of each flat band of sea. Taller water is paler. */
export const COAST_BAND_FLOORS_M = [0.5, 1, 1.5, 2.5, 3.5, 5] as const;

export interface SeaBandShape {
  floorM: number;
  /** One closed SVG path covering all water at or above `floorM`. */
  path: string;
}

function round1(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/**
 * Flat bands of sea by swell height, as SVG paths in map units. Each band
 * covers the ones above it, so drawing them in order stacks paler water on
 * darker, the way the coast hero stacks its wave bands.
 *
 * Readings are taken on a grid of `stepUnits` and the band edge is placed
 * between grid points in proportion to their heights, so edges run smoothly
 * instead of stepping from cell to cell.
 */
export function seaBandShapes(
  field: SeaField,
  manifest: SwellMapManifest,
  box: FlatMapBox,
  stepUnits = 6
): SeaBandShape[] {
  const columns = Math.ceil(box.width / stepUnits);
  const rows = Math.ceil(box.height / stepUnits);
  const stride = columns + 1;
  const heights = new Float32Array(stride * (rows + 1)).fill(-1);
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const reading = readSeaAt(field, manifest, box, column * stepUnits, row * stepUnits);
      if (reading !== undefined) heights[row * stride + column] = reading.heightM;
    }
  }
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ] as const;
  return COAST_BAND_FLOORS_M.map((floorM) => {
    const parts: string[] = [];
    for (let row = 0; row < rows; row += 1) {
      let runStart = -1;
      for (let column = 0; column <= columns; column += 1) {
        const values = corners.map(([dx, dy]) =>
          column < columns ? (heights[(row + dy) * stride + column + dx] ?? -1) : -1
        );
        const inside = values.filter((value) => value >= floorM).length;
        if (inside === 4) {
          if (runStart < 0) runStart = column;
          continue;
        }
        if (runStart >= 0) {
          const width = (column - runStart) * stepUnits;
          parts.push(
            `M${runStart * stepUnits} ${row * stepUnits}h${width}v${stepUnits}h${-width}z`
          );
          runStart = -1;
        }
        if (inside === 0) continue;
        const points: string[] = [];
        corners.forEach(([dx, dy], index) => {
          const value = values[index] ?? -1;
          const next = corners[(index + 1) % 4] ?? corners[0];
          const nextValue = values[(index + 1) % 4] ?? -1;
          const x = column + dx;
          const y = row + dy;
          if (value >= floorM) points.push(`${round1(x * stepUnits)} ${round1(y * stepUnits)}`);
          if (value >= floorM !== nextValue >= floorM) {
            const low = Math.max(value, 0);
            const high = Math.max(nextValue, 0);
            const share =
              high === low ? 0.5 : Math.min(1, Math.max(0, (floorM - low) / (high - low)));
            points.push(
              `${round1((x + (column + next[0] - x) * share) * stepUnits)} ${round1((y + (row + next[1] - y) * share) * stepUnits)}`
            );
          }
        });
        // Two opposite corners above the floor with lower water between them are
        // two separate regions, not one.
        const opposite = inside === 2 && values.map((value) => value >= floorM);
        const middle = values.reduce((sum, value) => sum + Math.max(value, 0), 0) / 4;
        if (opposite && opposite[0] === opposite[2] && middle < floorM) {
          const ordered = opposite[0] ? [...points.slice(-1), ...points.slice(0, -1)] : points;
          parts.push(`M${ordered.slice(0, 3).join('L')}z`, `M${ordered.slice(3).join('L')}z`);
          continue;
        }
        if (points.length >= 3) parts.push(`M${points.join('L')}z`);
      }
    }
    return { floorM, path: parts.join('') };
  });
}

export interface CoastCrest {
  x: number;
  y: number;
  /** Bearing the swell travels towards, degrees clockwise from north (up). */
  towardsDeg: number;
  /** Crest length in map units. Longer period draws a longer crest. */
  length: number;
  heightM: number;
  periodS: number;
}

/**
 * Wave crests on a staggered grid over the map. A crest lies across the
 * direction of travel and is left out where the swell is too small to claim.
 */
export function coastCrests(
  field: SeaField,
  manifest: SwellMapManifest,
  box: FlatMapBox,
  spacing = 26
): CoastCrest[] {
  const crests: CoastCrest[] = [];
  let line = 0;
  for (let y = spacing / 2; y < box.height; y += spacing * 0.8) {
    const shift = line % 2 === 0 ? 0 : spacing / 2;
    line += 1;
    for (let x = spacing / 2 + shift; x < box.width; x += spacing) {
      const reading = readSeaAt(field, manifest, box, x, y);
      if (reading === undefined || reading.heightM < MIN_CREST_HEIGHT_M) continue;
      crests.push({
        x,
        y,
        towardsDeg: (reading.fromDeg + 180) % 360,
        length: Math.min(20, 5 + reading.periodS * 0.9),
        heightM: reading.heightM,
        periodS: reading.periodS,
      });
    }
  }
  return crests;
}
