import type { TideEvent } from '@tonnta/types';

const HOUR_MS = 3_600_000;
const STEP_MS = 10 * 60_000;
/** High and low water are about six hours apart. A longer gap means one is missing. */
const MAX_GAP_MS = 9 * HOUR_MS;
/** Keeps the line and its dots inside the box. */
const PAD = 5;

export interface TideMark {
  timeMs: number;
  /** ISO 8601, UTC. */
  time: string;
  kind: 'high' | 'low';
  heightM: number;
}

export interface TideCurve {
  /** Predicted high and low waters, earliest first. */
  marks: TideMark[];
  lowM: number;
  highM: number;
}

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

/** The tide to draw, or undefined without at least two predictions. */
export function buildTideCurve(tides: readonly TideEvent[]): TideCurve | undefined {
  const byTime = new Map<number, TideMark>();
  for (const { time, kind, heightM } of tides) {
    const timeMs = Date.parse(time);
    if (!Number.isFinite(timeMs) || !Number.isFinite(heightM)) continue;
    byTime.set(timeMs, { timeMs, time, kind, heightM });
  }
  const marks = [...byTime.values()].sort((a, b) => a.timeMs - b.timeMs);
  if (marks.length < 2) return undefined;
  const heights = marks.map((mark) => mark.heightM);
  return { marks, lowM: Math.min(...heights), highM: Math.max(...heights) };
}

function pairAround(
  { marks }: TideCurve,
  timeMs: number
): { from: TideMark; to: TideMark } | undefined {
  const next = marks.findIndex((mark) => mark.timeMs >= timeMs);
  const to = marks[next];
  const from = marks[to?.timeMs === timeMs && next === 0 ? 0 : next - 1];
  if (from === undefined || to === undefined) return undefined;
  if (to.timeMs - from.timeMs > MAX_GAP_MS) return undefined;
  if (from !== to && from.kind === to.kind) return undefined;
  return { from, to };
}

/**
 * The level at a moment, eased between the high and low water either side.
 * Undefined beyond the predictions, or where one between them is missing.
 */
export function tideLevelAt(curve: TideCurve, timeMs: number): number | undefined {
  const exact = curve.marks.find((mark) => mark.timeMs === timeMs);
  if (exact !== undefined) return exact.heightM;
  const pair = pairAround(curve, timeMs);
  if (pair === undefined) return undefined;
  const { from, to } = pair;
  const share = (timeMs - from.timeMs) / (to.timeMs - from.timeMs);
  return from.heightM + ((to.heightM - from.heightM) * (1 - Math.cos(Math.PI * share))) / 2;
}

/** Whether the water is coming in or going out. Undefined where the level is unknown. */
export function tideTrendAt(curve: TideCurve, timeMs: number): 'rising' | 'falling' | undefined {
  const pair = pairAround(curve, timeMs + 1);
  if (pair === undefined) return undefined;
  return pair.to.kind === 'high' ? 'rising' : 'falling';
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
