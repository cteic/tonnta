import { tideLevelAt } from '@tonnta/data';
import type { TideCurve, TideMark } from '@tonnta/data';

export { buildTideCurve, tideLevelAt, tideTrendAt } from '@tonnta/data';
export type { TideCurve, TideMark } from '@tonnta/data';

const HOUR_MS = 3_600_000;
const STEP_MS = 10 * 60_000;
/** Keeps the line and its dots inside the box. */
const PAD = 5;

export interface TideBox {
  width: number;
  height: number;
}

export interface TideColumn {
  /** Absent where the predictions do not reach. */
  line?: string;
  area?: string;
  marks: { x: number; y: number; mark: TideMark }[];
}

/** One hour's piece of the curve. Neighbouring hours meet at the column edge. */
export function tideColumnFor(curve: TideCurve, startMs: number, box: TideBox): TideColumn {
  const endMs = startMs + HOUR_MS;
  const span = Math.max(curve.highM - curve.lowM, 0.1);
  const xOf = (timeMs: number) => ((timeMs - startMs) / HOUR_MS) * box.width;
  const yOf = (levelM: number) => PAD + ((curve.highM - levelM) / span) * (box.height - 2 * PAD);

  const inHour = curve.marks.filter((mark) => mark.timeMs >= startMs && mark.timeMs <= endMs);
  const times = new Set(inHour.map((mark) => mark.timeMs));
  for (let timeMs = startMs; timeMs <= endMs; timeMs += STEP_MS) times.add(timeMs);
  const points: { x: number; y: number }[] = [];
  for (const timeMs of [...times].sort((a, b) => a - b)) {
    const levelM = tideLevelAt(curve, timeMs);
    if (levelM !== undefined) points.push({ x: xOf(timeMs), y: yOf(levelM) });
  }

  const column: TideColumn = {
    marks: inHour
      .filter((mark) => mark.timeMs < endMs)
      .map((mark) => ({ x: xOf(mark.timeMs), y: yOf(mark.heightM), mark })),
  };
  const first = points[0];
  const last = points[points.length - 1];
  if (first === undefined || last === undefined || first === last) return column;
  const line = points
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join('');
  column.line = line;
  column.area = `${line}L${last.x.toFixed(1)} ${box.height}L${first.x.toFixed(1)} ${box.height}Z`;
  return column;
}
