'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';

import { compassPoint, estimateWaveEnergyKj, formatHour } from '@tonnta/data';
import type { HourlyConditions, SwellComponent, TideEvent, TideGaugeReading } from '@tonnta/types';
import { useAppTheme } from '@tonnta/web-shell';

import {
  buildForecastTimeline,
  buildTideTrace,
  initialForecastSlot,
  slotOnDay,
  summarizeDayParts,
} from '@/lib/hourly-forecast';
import type { ForecastDay, ForecastSlot } from '@/lib/hourly-forecast';

import styles from './hourly-timeline.module.css';

const CELL = 54;
const CREST =
  'M0 1C.2 .88 .22 .34 .49 .12C.58 .045 .69 0 .76 0C.89 0 .97 .09 1 .23C.9 .14 .84 .16 .79 .25C.7 .43 .77 .61 .91 .73L1 1Z';
const FOAM = 'M.49 .12C.58 .045 .69 0 .76 0C.89 0 .97 .09 1 .23C.9 .14 .84 .16 .79 .25';
const CHART_HEIGHT = 60;
const TIDE_HEIGHT = 45;
const HOUR_MS = 3_600_000;
const NO_TIDE_PREDICTIONS: readonly TideGaugeReading[] = [];

export interface SwipeDay {
  step: -1 | 1;
}

interface TimelineProps {
  hours: HourlyConditions[];
  tides: TideEvent[];
  tidePredictions?: readonly TideGaugeReading[] | undefined;
  timezone: string;
  tideStation?: string | undefined;
  loadedAt: number;
  swipeDay: SwipeDay | undefined;
}

function Crest({
  height,
  scale,
  x,
  width,
  tone,
}: {
  height: number | undefined;
  scale: number;
  x: number;
  width: number;
  tone: 'primary' | 'secondary' | 'combined';
}) {
  if (height === undefined || height <= 0) return null;
  const h = (height / scale) * CHART_HEIGHT;
  return (
    <g
      className={styles[tone]}
      transform={`translate(${x} ${CHART_HEIGHT - h}) scale(${width} ${h})`}
    >
      <path d={CREST} fill="currentColor" opacity=".52" />
      <path
        d={FOAM}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

function WaveGlyphs({ hour, scale }: { hour: HourlyConditions | undefined; scale: number }) {
  const primary = hour?.primarySwell?.heightM;
  const secondary = hour?.secondarySwell?.heightM;
  const hasComponents = primary !== undefined || secondary !== undefined;
  return (
    <svg
      viewBox={`0 0 ${CELL} ${CHART_HEIGHT}`}
      width={CELL}
      height={CHART_HEIGHT}
      aria-hidden="true"
    >
      {hasComponents ? (
        <>
          <Crest height={primary} scale={scale} tone="primary" x={3} width={34} />
          <Crest height={secondary} scale={scale} tone="secondary" x={28} width={23} />
        </>
      ) : (
        <Crest height={hour?.waveHeightM} scale={scale} tone="combined" x={8} width={37} />
      )}
    </svg>
  );
}

function period(swell: SwellComponent | undefined): string {
  return swell?.periodS === undefined ? '–' : `${Math.round(swell.periodS)}s`;
}

function bearing(swell: SwellComponent | undefined): string {
  return swell?.directionDeg === undefined ? '–' : compassPoint(swell.directionDeg);
}

function SwellFacts({ part }: { part: SwellComponent | undefined }) {
  if (part === undefined) return <small>Not available</small>;
  return (
    <small>
      {part.heightM === undefined ? '–' : `${part.heightM.toFixed(1)} m`} · {period(part)} ·{' '}
      {part.directionDeg === undefined ? 'bearing –' : `from ${bearing(part)}`}
    </small>
  );
}

function Clock({ slot }: { slot: ForecastSlot }) {
  return (
    <time dateTime={new Date(slot.timeMs).toISOString()} title={`${slot.clock} ${slot.offset}`}>
      {slot.clock}
    </time>
  );
}

function TideLabel({ tide, timezone }: { tide: TideEvent; timezone: string }) {
  return (
    <>
      {tide.kind === 'high' ? 'High' : 'Low'}{' '}
      <time dateTime={tide.time}>{formatHour(tide.time, timezone)}</time> ·{' '}
      {tide.heightM.toFixed(1)} m
    </>
  );
}

function HourColumn({
  slot,
  index,
  scale,
  selected,
  timezone,
}: {
  slot: ForecastSlot;
  index: number;
  scale: number;
  selected: boolean;
  timezone: string;
}) {
  const h = slot.hour;
  const energy = h === undefined ? undefined : estimateWaveEnergyKj(h.waveHeightM, h.wavePeriodS);
  return (
    <div className={styles.column} data-hour-index={index} data-selected={selected}>
      <div className={styles.clock}>
        <Clock slot={slot} />
      </div>
      <div className={styles.crests}>
        <WaveGlyphs hour={h} scale={scale} />
      </div>
      {h !== undefined && h.primarySwell === undefined && h.secondarySwell === undefined ? (
        <>
          <div className={styles.combined} title="Combined wave period">
            {Math.round(h.wavePeriodS)}s
          </div>
          <div className={styles.combined} title="Combined waves from">
            {compassPoint(h.waveDirectionDeg)}
          </div>
        </>
      ) : (
        <>
          <div className={styles.pair}>
            <span className={styles.primary}>{period(h?.primarySwell)}</span>
            <span className={styles.secondary}>{period(h?.secondarySwell)}</span>
          </div>
          <div className={styles.pair}>
            <span className={styles.primary}>{bearing(h?.primarySwell)}</span>
            <span className={styles.secondary}>{bearing(h?.secondarySwell)}</span>
          </div>
        </>
      )}
      <div className={styles.energy}>{energy ?? '–'}</div>
      <div className={styles.wind}>
        {h === undefined ? (
          '–'
        ) : (
          <>
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
              <path
                d="M8 1 13 10 8 8 3 10ZM8 8v7"
                fill="currentColor"
                stroke="currentColor"
                transform={`rotate(${(h.windDirectionDeg + 180) % 360} 8 8)`}
              />
            </svg>
            {Math.round(h.windSpeedKmh)}
          </>
        )}
      </div>
      <div className={styles.tide}>
        {slot.tides.length === 0
          ? '–'
          : slot.tides.map((tide) => (
              <span key={tide.time} title={`${tide.heightM.toFixed(1)} m OD Malin`}>
                {tide.kind === 'high' ? 'High' : 'Low'}
                <br />
                {formatHour(tide.time, timezone)}
              </span>
            ))}
      </div>
    </div>
  );
}

function DaySpark({ day, scale }: { day: ForecastDay; scale: number }) {
  const runs: string[] = [];
  let part = '';
  day.heights.forEach((height, i) => {
    if (height === undefined) {
      if (part) runs.push(part);
      part = '';
      return;
    }
    const x = day.heights.length > 1 ? (i * 34) / (day.heights.length - 1) : 17;
    const y = 12 - (height / scale) * 11;
    part += part ? ` L${x} ${y}` : `M${x} ${y}`;
  });
  if (part) runs.push(part);
  return (
    <svg viewBox="0 0 34 14" width="34" height="14" aria-hidden="true">
      <path d={runs.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

function TideTrace({
  trace,
  slots,
}: {
  trace: ReturnType<typeof buildTideTrace>;
  slots: readonly ForecastSlot[];
}) {
  const start = slots[0]?.timeMs;
  if (start === undefined || trace.runs.length === 0) return null;
  const w = slots.length * CELL;
  const x = (ms: number) => ((ms - start) / HOUR_MS + 0.5) * CELL;
  const y = (m: number) =>
    TIDE_HEIGHT - 2 - ((m - trace.low) / (trace.high - trace.low)) * (TIDE_HEIGHT - 4);
  return (
    <svg
      className={styles.tideTrace}
      viewBox={`0 0 ${w} ${TIDE_HEIGHT}`}
      width={w}
      height={TIDE_HEIGHT}
      aria-hidden="true"
      data-testid="hourly-tide-curve"
    >
      {trace.runs.map((run) => {
        const first = run[0];
        const last = run.at(-1);
        if (first === undefined || last === undefined) return null;
        if (first === last) {
          return (
            <circle
              key={first.timeMs}
              cx={x(first.timeMs)}
              cy={y(first.levelM)}
              r={2}
              fill="currentColor"
            />
          );
        }
        const path = run
          .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(point.timeMs)} ${y(point.levelM)}`)
          .join(' ');
        return (
          <g key={first.timeMs}>
            <path
              d={`${path}V${TIDE_HEIGHT}H${x(first.timeMs)}Z`}
              fill="currentColor"
              opacity=".14"
            />
            <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" />
          </g>
        );
      })}
    </svg>
  );
}

function SelectedSummary({
  slot,
  timezone,
  tideLevel,
}: {
  slot: ForecastSlot | undefined;
  timezone: string;
  tideLevel: number | undefined;
}) {
  const h = slot?.hour;
  const energy = h === undefined ? undefined : estimateWaveEnergyKj(h.waveHeightM, h.wavePeriodS);
  return (
    <div className={styles.summary} role="status" aria-atomic="true">
      <div className={styles.selectedTime}>
        {slot ? (
          <>
            {slot.dayKey} · <Clock slot={slot} /> <small>{slot.offset}</small>
          </>
        ) : null}
      </div>
      <div className={styles.readings}>
        <span>
          <b>{h === undefined ? '–' : `${h.waveHeightM.toFixed(1)} m`}</b>
          <small>
            {h === undefined
              ? 'Waves unavailable'
              : `Combined waves · ${Math.round(h.wavePeriodS)}s`}
          </small>
        </span>
        <span>
          <b>{h === undefined ? '–' : `${Math.round(h.windSpeedKmh)} km/h`}</b>
          <small>
            {h === undefined ? 'Wind unavailable' : `Wind from ${compassPoint(h.windDirectionDeg)}`}
          </small>
        </span>
        <span className={styles.energyText}>
          <b>{energy === undefined ? '–' : `≈ ${energy} kJ`}</b>
          <small>Wave energy</small>
        </span>
      </div>
      <div className={styles.components}>
        <span className={styles.primary}>
          <b>Primary swell</b>
          <SwellFacts part={h?.primarySwell} />
        </span>
        <span className={styles.secondary}>
          <b>Secondary swell</b>
          <SwellFacts part={h?.secondarySwell} />
        </span>
      </div>
      <p className={styles.selectedTide}>
        {tideLevel === undefined
          ? 'Predicted tide at this hour: –'
          : `Predicted tide at this hour: ${tideLevel.toFixed(1)} m OD Malin`}
        {slot?.tides.map((tide) => (
          <span key={tide.time}>
            <TideLabel tide={tide} timezone={timezone} /> OD Malin
          </span>
        ))}
      </p>
    </div>
  );
}

export function HourlyTimeline({
  hours,
  tides,
  tidePredictions = NO_TIDE_PREDICTIONS,
  timezone,
  tideStation,
  loadedAt,
  swipeDay,
}: TimelineProps) {
  const { theme } = useAppTheme();
  const { slots, days, scale } = useMemo(
    () => buildForecastTimeline(hours, tides, timezone),
    [hours, tides, timezone]
  );
  const trace = useMemo(
    () => buildTideTrace(tidePredictions, slots[0]?.timeMs ?? 0, slots.at(-1)?.timeMs ?? 0),
    [tidePredictions, slots]
  );
  const firstIndex = initialForecastSlot(slots, loadedAt);
  const [selected, setSelected] = useState(firstIndex);
  const [expanded, setExpanded] = useState(false);
  const focusChart = useRef(false);
  const seenSwipe = useRef<SwipeDay | undefined>(undefined);
  const selectedRef = useRef(firstIndex);
  const requestedIndex = useRef<number | undefined>(undefined);
  const viewport = useRef<HTMLDivElement>(null);
  const activeDayButton = useRef<HTMLButtonElement>(null);
  const dayRail = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; left: number; moved: boolean } | undefined>(
    undefined
  );
  const suppressClick = useRef(false);
  const slot = slots[selected];
  const dayKey = slot?.dayKey;
  const dayNumber = days.findIndex((day) => day.key === dayKey);
  const parts = useMemo(() => summarizeDayParts(slots, dayKey ?? ''), [slots, dayKey]);

  const choose = useCallback(
    (index: number, smooth = false) => {
      const next = Math.max(0, Math.min(slots.length - 1, index));
      selectedRef.current = next;
      setSelected(next);
      const el = viewport.current;
      requestedIndex.current = undefined;
      if (el !== null && Math.abs(el.scrollLeft - next * CELL) > 1) {
        requestedIndex.current = next;
        el.scrollTo({
          left: next * CELL,
          behavior:
            smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
              ? 'smooth'
              : 'instant',
        });
      }
    },
    [slots.length]
  );

  useEffect(() => {
    const el = viewport.current;
    if (el === null) return;
    requestedIndex.current = undefined;
    el.scrollLeft = selectedRef.current * CELL;
    if (focusChart.current) {
      el.focus({ preventScroll: true });
      focusChart.current = false;
    }
  }, [expanded, slots.length]);

  useEffect(() => {
    const rail = dayRail.current;
    const button = activeDayButton.current;
    if (rail === null || button === null) return;
    const left = button.offsetLeft;
    const right = left + button.offsetWidth;
    if (left < rail.scrollLeft) rail.scrollLeft = left;
    if (right > rail.scrollLeft + rail.clientWidth) rail.scrollLeft = right - rail.clientWidth;
  }, [dayNumber]);

  useEffect(() => {
    if (swipeDay === undefined || seenSwipe.current === swipeDay) return;
    seenSwipe.current = swipeDay;
    const current = slots[selectedRef.current];
    const currentDay = days.findIndex((day) => day.key === current?.dayKey);
    const next = days[currentDay + swipeDay.step];
    if (next !== undefined) choose(slotOnDay(slots, next, current));
  }, [choose, swipeDay, slots, days]);

  function openPart(index: number) {
    focusChart.current = true;
    choose(index);
    setExpanded(true);
  }

  function scrollUpdate() {
    const el = viewport.current;
    if (el === null || el.clientWidth === 0 || !slots.length) return;
    const index = Math.max(0, Math.min(slots.length - 1, Math.round(el.scrollLeft / CELL)));
    if (requestedIndex.current !== undefined) {
      if (index === requestedIndex.current) requestedIndex.current = undefined;
      return;
    }
    selectedRef.current = index;
    setSelected(index);
  }

  function keydown(event: KeyboardEvent<HTMLDivElement>) {
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    const delta = step[event.key];
    if (delta !== undefined) {
      event.preventDefault();
      choose(selectedRef.current + delta, true);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      choose(event.key === 'Home' ? 0 : slots.length - 1);
    } else if (event.key === 'PageDown' || event.key === 'PageUp') {
      event.preventDefault();
      const next = days[dayNumber + (event.key === 'PageDown' ? 1 : -1)];
      if (next !== undefined) choose(slotOnDay(slots, next, slot));
    }
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    requestedIndex.current = undefined;
    suppressClick.current = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      left: event.currentTarget.scrollLeft,
      moved: false,
    };
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 6) return;
    if (!d.moved) {
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = 'true';
      d.moved = true;
    }
    event.currentTarget.scrollLeft = d.left - dx;
  }

  function pointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    suppressClick.current = drag.current.moved;
    drag.current = undefined;
    delete event.currentTarget.dataset.dragging;
  }

  const { tokens } = theme;
  const light = theme.hero === 'cairt' || theme.hero === 'postaer';
  const colours: CSSProperties & Record<`--forecast-${string}`, string> = {
    '--forecast-bg': tokens.bg,
    '--forecast-surface': tokens.surface,
    '--forecast-line': tokens.border,
    '--forecast-text': tokens.text,
    '--forecast-muted': tokens.textSoft,
    '--forecast-accent': tokens.accent,
    '--forecast-warm': light ? '#7B3B19' : '#F6C67A',
    '--forecast-primary': light ? '#276F64' : '#AAD9CB',
    '--forecast-secondary': light ? '#664594' : '#C1ADEA',
    '--forecast-cell': `${CELL}px`,
  };

  if (slots.length === 0) {
    return (
      <section
        className={styles.card}
        style={colours}
        aria-labelledby="hourly-forecast-heading"
        data-forecast-panel
      >
        <div className={styles.header}>
          <h2 id="hourly-forecast-heading" className={styles.heading}>
            Surf forecast
          </h2>
        </div>
        <p className={styles.guide}>Forecast currently unavailable.</p>
      </section>
    );
  }

  return (
    <section
      className={styles.card}
      style={colours}
      aria-labelledby="hourly-forecast-heading"
      data-forecast-panel
    >
      <div className={styles.header}>
        <h2 id="hourly-forecast-heading" className={styles.heading}>
          {expanded ? 'Hourly forecast' : 'Surf forecast'}
        </h2>
        <button
          type="button"
          className={styles.disclosure}
          aria-controls="hourly-forecast-detail"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Day overview' : 'Show hourly'}
        </button>
      </div>
      <div className={styles.days} role="group" aria-label="Forecast days" ref={dayRail}>
        {days.map((day, i) => {
          const heights = day.heights.filter((height) => height !== undefined);
          const peak = heights.length ? `${Math.max(...heights).toFixed(1)} m` : '–';
          return (
            <button
              type="button"
              key={day.key}
              aria-pressed={i === dayNumber}
              ref={i === dayNumber ? activeDayButton : undefined}
              onClick={() => choose(slotOnDay(slots, day, slot))}
            >
              <b>{day.label}</b>
              {expanded ? <DaySpark day={day} scale={scale} /> : null}
              <span>{peak}</span>
            </button>
          );
        })}
      </div>
      {expanded ? null : (
        <div className={styles.overview}>
          <p className={styles.overviewLabel}>Peak combined waves · local time</p>
          <div className={styles.partGrid} role="group" aria-label="Forecast by time of day">
            {parts.map((part) => {
              const start = part.peak?.index ?? part.firstIndex;
              return (
                <button
                  key={part.id}
                  type="button"
                  className={styles.part}
                  aria-controls="hourly-forecast-detail"
                  aria-label={`Open ${part.label.toLowerCase()} hourly forecast, ${part.hours}. ${part.peak === undefined ? 'No data available' : `Peak ${part.peak.heightM.toFixed(1)} metres at ${Math.round(part.peak.periodS)} seconds`}`}
                  disabled={start === undefined}
                  onClick={() => {
                    if (start !== undefined) openPart(start);
                  }}
                >
                  <b className={styles.partTitle}>
                    {part.label}
                    <span aria-hidden="true">↗</span>
                  </b>
                  <span className={styles.partHours}>
                    {part.id === 'night' ? (
                      <>
                        00:00–06:00
                        <br />
                        18:00–24:00
                      </>
                    ) : (
                      part.hours
                    )}
                  </span>
                  <span className={styles.partReading}>
                    {part.peak === undefined ? (
                      'Unavailable'
                    ) : (
                      <>
                        {part.peak.heightM.toFixed(1)} m{' '}
                        <small>· {Math.round(part.peak.periodS)}s</small>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div id="hourly-forecast-detail" hidden={!expanded}>
        {expanded ? (
          <>
            {' '}
            <SelectedSummary
              slot={slot}
              timezone={timezone}
              tideLevel={slot === undefined ? undefined : trace.exact.get(slot.timeMs)}
            />
            <div className={styles.chart}>
              <div className={styles.axis} aria-hidden="true">
                <div>Local</div>
                <div className={styles.scale}>
                  {[scale, (2 * scale) / 3, scale / 3, 0].map((value) => (
                    <span key={value}>
                      {Number(value.toFixed(1))}
                      {value === scale ? ' m' : ''}
                    </span>
                  ))}
                </div>
                <div>Period</div>
                <div>From</div>
                <div className={styles.energy}>≈ kJ</div>
                <div>
                  Wind
                  <br />
                  km/h
                </div>
                <div>Tide</div>
              </div>
              <div
                ref={viewport}
                className={styles.viewport}
                role="group"
                tabIndex={0}
                aria-label="Hourly forecast timeline"
                aria-describedby="hourly-forecast-guide"
                onKeyDown={keydown}
                onScroll={scrollUpdate}
                onWheel={() => {
                  requestedIndex.current = undefined;
                }}
                onPointerDown={pointerDown}
                onPointerMove={pointerMove}
                onPointerUp={pointerEnd}
                onPointerCancel={pointerEnd}
                onPointerLeave={(event) => {
                  if (drag.current?.moved !== true) pointerEnd(event);
                }}
                onClick={(event) => {
                  if (suppressClick.current) return;
                  const target = event.target;
                  if (!(target instanceof Element)) return;
                  const index = target.closest<HTMLElement>('[data-hour-index]')?.dataset.hourIndex;
                  if (index !== undefined) choose(Number(index), true);
                }}
              >
                <div
                  className={styles.track}
                  aria-hidden="true"
                  data-tide-curve={trace.runs.some((run) => run.length > 1)}
                >
                  <TideTrace trace={trace} slots={slots} />
                  {slots.map((item, index) => (
                    <HourColumn
                      key={item.timeMs}
                      slot={item}
                      index={index}
                      scale={scale}
                      selected={index === selected}
                      timezone={timezone}
                    />
                  ))}
                </div>
              </div>
              <div className={styles.cursor} aria-hidden="true" />
            </div>
            <p id="hourly-forecast-guide" className={styles.guide}>
              Swipe the chart or use the arrow keys to browse hours. Pick a date to jump days.
            </p>
            <p className={styles.guide}>
              {tideStation === undefined || (tides.length === 0 && trace.runs.length === 0)
                ? 'No predicted tide events available.'
                : `Predicted tides at ${tideStation} · heights in metres relative to OD Malin.`}{' '}
              <a href="/swell">Open regional swell map</a>
            </p>
            <details className={styles.help}>
              <summary>About wave energy and swell colours</summary>
              <p>
                Energy in kJ is a deep-water estimate for one metre of crest across one wavelength,
                from combined height and mean period. It is not power or a reading at the beach. A
                neutral wave shows combined height when no separate swell heights are available.
              </p>
            </details>
          </>
        ) : null}
      </div>
    </section>
  );
}
