export interface SeaProbe {
  x: number;
  y: number;
}

interface SeaBox {
  width: number;
  height: number;
}

export const PROBE_STEP = 10;
export const PROBE_LEAP = 30;

const MOVES: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(0, value));
}

/**
 * Where an arrow key takes the reading point: 10 map units, or 30 with Shift,
 * never past the edge of the map. Starts from the middle of the map when no
 * point is set. Undefined for any other key.
 */
export function moveProbe(
  from: SeaProbe | undefined,
  key: string,
  leap: boolean,
  box: SeaBox
): SeaProbe | undefined {
  const move = MOVES[key];
  if (move === undefined) return undefined;
  const start = from ?? { x: box.width / 2, y: box.height / 2 };
  const distance = leap ? PROBE_LEAP : PROBE_STEP;
  return {
    x: clamp(start.x + move[0] * distance, box.width),
    y: clamp(start.y + move[1] * distance, box.height),
  };
}
