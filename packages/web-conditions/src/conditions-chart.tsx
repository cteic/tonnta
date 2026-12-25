'use client';

import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { useId, useState } from 'react';

import {
  buildChartGeometry,
  formatDayName,
  formatHour,
  hourIndexAt,
  nightBands,
  surfChartHourLabel,
} from '@tonnta/data';
import type { SurfChartHour } from '@tonnta/data';
import type { ThemeTokens } from '@tonnta/web-shell';
import { useAppTheme } from '@tonnta/web-shell';

interface ConditionsChartProps {
  hours: SurfChartHour[];
  timezone: string;
}

const box = { width: 600, height: 140, top: 8, bottom: 4, left: 0, right: 0 };

const base = box.height - box.bottom;
const depth = base - box.top;

type ChartGeometry = ReturnType<typeof buildChartGeometry>;

const HEADING_ROW: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 8,
};
const HEADING: CSSProperties = { fontSize: 16, margin: 0 };
const SMALL_TEXT: CSSProperties = { fontSize: 12 };
const NOTE_TEXT: CSSProperties = { fontSize: 13 };
const SLIDER: CSSProperties = { cursor: 'crosshair', touchAction: 'pan-y', position: 'relative' };
const PLOT: CSSProperties = { display: 'block' };
const TICKS: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(4,1fr)',
  fontSize: 12,
};
const LEGEND: CSSProperties = {
  display: 'flex',
  gap: '6px 16px',
  flexWrap: 'wrap',
  marginTop: 12,
  fontSize: 12,
};
const DASHED_LINE: CSSProperties = { borderTopStyle: 'dashed' };

interface ChartMetric {
  name: string;
  value: string | number;
  unit: string;
}

function selectedMetrics(hour: SurfChartHour, timezone: string): ChartMetric[] {
  return [
    { name: formatDayName(hour.time, timezone), value: formatHour(hour.time, timezone), unit: '' },
    { name: 'Waves', value: hour.waveHeightM?.toFixed(1) ?? '—', unit: 'm' },
    {
      name: 'Wind',
      value: hour.windSpeedKmh === undefined ? '—' : Math.round(hour.windSpeedKmh),
      unit: 'km/h',
    },
  ];
}

interface ChartMetricsProps {
  metrics: ChartMetric[];
  tokens: ThemeTokens;
}

function ChartMetrics({ metrics, tokens }: ChartMetricsProps) {
  return (
    <div className="tonnta-metrics" aria-hidden="true">
      {metrics.map((metric) => (
        <div key={metric.name}>
          <div style={{ ...SMALL_TEXT, color: tokens.textSoft }}>{metric.name}</div>
          <strong>{metric.value}</strong> <small>{metric.unit}</small>
        </div>
      ))}
    </div>
  );
}

interface ChartPlotProps {
  geometry: ChartGeometry;
  fillId: string;
  marker: number;
  tokens: ThemeTokens;
}

function ChartPlot({ geometry, fillId, marker, tokens }: ChartPlotProps) {
  const sea = tokens.positive;
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height={140}
      viewBox="0 0 600 140"
      preserveAspectRatio="none"
      style={PLOT}
    >
      <defs>
        <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={sea} stopOpacity={0.45} />
          <stop offset="1" stopColor={sea} stopOpacity={0.035} />
        </linearGradient>
      </defs>
      {[box.top, box.top + depth / 2, base].map((y) => (
        <line
          key={y}
          x1={0}
          x2={box.width}
          y1={y}
          y2={y}
          stroke={tokens.textMuted}
          strokeOpacity={0.17}
        />
      ))}
      {nightBands(geometry.bands).map((band) => (
        <rect
          key={band.time}
          x={band.x}
          width={band.width}
          y={box.top}
          height={128}
          fill={tokens.text}
          opacity={0.09}
        />
      ))}
      <path d={geometry.waveArea} fill={'url(#' + fillId + ')'} />
      <path
        d={geometry.waveLine}
        fill="none"
        stroke={sea}
        strokeWidth={2.5}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={geometry.windLine}
        fill="none"
        stroke={tokens.textMuted}
        strokeWidth={1.75}
        strokeDasharray="5 4"
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={marker}
        x2={marker}
        y1={box.top}
        y2={136}
        stroke={tokens.accent}
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

interface ChartPointsProps {
  hour: SurfChartHour;
  geometry: ChartGeometry;
  marker: number;
  tokens: ThemeTokens;
}

/** The dots on the wave and wind lines at the selected hour. */
function ChartPoints({ hour, geometry, marker, tokens }: ChartPointsProps) {
  const cursorX = (marker / box.width) * 100 + '%';
  return (
    <>
      {hour.waveHeightM !== undefined && (
        <span
          aria-hidden="true"
          className="tonnta-point"
          style={{
            left: cursorX,
            top: base - (depth * hour.waveHeightM) / geometry.waveMaxM,
            background: tokens.positive,
            borderColor: tokens.bg,
          }}
        />
      )}
      {hour.windSpeedKmh !== undefined && (
        <span
          aria-hidden="true"
          className="tonnta-point"
          style={{
            left: cursorX,
            top: base - (depth * hour.windSpeedKmh) / geometry.windMaxKmh,
            background: tokens.bg,
            borderColor: tokens.textMuted,
          }}
        />
      )}
    </>
  );
}

interface ChartTicksProps {
  ticks: ChartGeometry['ticks'];
  timezone: string;
  tokens: ThemeTokens;
}

function ChartTicks({ ticks, timezone, tokens }: ChartTicksProps) {
  return (
    <div style={{ ...TICKS, color: tokens.textSoft }}>
      {ticks.map((tick) => (
        <span key={tick.time}>{formatHour(tick.time, timezone)}</span>
      ))}
    </div>
  );
}

interface ChartLegendProps {
  geometry: ChartGeometry;
  tokens: ThemeTokens;
}

function ChartLegend({ geometry, tokens }: ChartLegendProps) {
  return (
    <div style={{ ...LEGEND, color: tokens.textSoft }}>
      <span>
        <i className="tonnta-line" style={{ borderColor: tokens.positive }} />
        Waves 0–{geometry.waveMaxM}m
      </span>
      <span>
        <i className="tonnta-line" style={DASHED_LINE} />
        Wind 0–{geometry.windMaxKmh}km/h
      </span>
      <span>Shaded outside daylight</span>
    </div>
  );
}

export function ConditionsChart({ hours, timezone }: ConditionsChartProps) {
  const {
    theme: { tokens },
  } = useAppTheme();
  const fillId = 'wave-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [selected, setSelected] = useState(0);
  const hour = hours[selected];
  if (!hour) return null;
  const geometry = buildChartGeometry(hours, box);
  const missing = hours.filter((slot) => slot.waveHeightM === undefined).length;
  const marker = geometry.centres[selected] ?? 0;
  function scrub(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    setSelected(
      hourIndexAt(((event.clientX - bounds.left) * box.width) / bounds.width, hours.length, box)
    );
  }
  function step(event: KeyboardEvent<HTMLDivElement>) {
    const steps = new Map([
      ['ArrowLeft', selected - 1],
      ['ArrowDown', selected - 1],
      ['ArrowRight', selected + 1],
      ['ArrowUp', selected + 1],
      ['Home', 0],
      ['End', hours.length - 1],
    ]);
    const next = steps.get(event.key);
    if (next === undefined) return;
    event.preventDefault();
    setSelected(Math.min(hours.length - 1, Math.max(0, next)));
  }
  return (
    <section
      style={{
        background: tokens.surface,
        border: '1px solid ' + tokens.border,
        borderRadius: tokens.cardRadiusPx ?? 16,
        padding: 16,
      }}
    >
      <div style={HEADING_ROW}>
        <h2 style={HEADING}>Next 24 hours</h2>
        <span style={{ ...SMALL_TEXT, color: tokens.textSoft }}>Drag to explore</span>
      </div>
      {missing > 0 && (
        <p style={{ ...NOTE_TEXT, color: tokens.textSoft }}>
          Forecast unavailable for {missing} of the next 24 hours.
        </p>
      )}
      {missing < hours.length && (
        <>
          <ChartMetrics metrics={selectedMetrics(hour, timezone)} tokens={tokens} />
          <div
            role="slider"
            aria-label="Wave height and wind forecast for the next 24 hours"
            tabIndex={0}
            aria-valuemin={0}
            aria-valuemax={hours.length - 1}
            aria-valuenow={selected}
            aria-valuetext={surfChartHourLabel(hour, timezone)}
            data-testid="conditions-chart"
            style={SLIDER}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              scrub(event);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) scrub(event);
            }}
            onKeyDown={step}
          >
            <ChartPlot geometry={geometry} fillId={fillId} marker={marker} tokens={tokens} />
            <ChartPoints hour={hour} geometry={geometry} marker={marker} tokens={tokens} />
            <ChartTicks ticks={geometry.ticks} timezone={timezone} tokens={tokens} />
          </div>
          <ChartLegend geometry={geometry} tokens={tokens} />
        </>
      )}
    </section>
  );
}
