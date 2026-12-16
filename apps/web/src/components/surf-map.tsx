'use client';

import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import { useRef, useState } from 'react';

import { groupBreaks, IRELAND_MAP_BOX, irelandCoast, mapPoint, searchBreaks } from '@tonnta/data';
import type { MapBreak } from '@tonnta/data';
import {
  moveProbe,
  swellAtMapPoint,
  swellReadingLine,
  useMapSwell,
} from '@tonnta/feature-map-swell';
import type { SeaProbe } from '@tonnta/feature-map-swell';
import { useAppTheme } from '@tonnta/web-shell';

import { MapSwellLayer, WEB_SWELL_SOURCE } from '@/components/map-swell';
import { spotPath } from '@/lib/spot-links';
import { frameLabel, TILE_LABELS } from '@/lib/swell-map';

const RETRY_BUTTON: CSSProperties = {
  font: 'inherit',
  cursor: 'pointer',
  marginLeft: 8,
  padding: '4px 12px',
  borderRadius: 999,
  border: '1px solid rgba(214,224,219,.35)',
  color: '#E8ECEB',
  background: 'transparent',
};

export function SurfMap() {
  const {
    theme: { tokens: t },
  } = useAppTheme();
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState(false);
  const [cluster, setCluster] = useState<MapBreak[]>();
  const [highlight, setHighlight] = useState<MapBreak>();
  const matches = searchBreaks(query, only);
  const results = cluster ?? matches;
  const groups = groupBreaks(matches);
  const current = highlight ?? results[0];
  const point = current && mapPoint(current);
  const swell = useMapSwell(WEB_SWELL_SOURCE);
  const [probe, setProbe] = useState<SeaProbe>();
  const [probeOnLand, setProbeOnLand] = useState(false);
  const coast = useRef<SVGPathElement>(null);
  const [seaFocused, setSeaFocused] = useState(false);
  const ready = swell.state.status === 'ready' ? swell.state : undefined;
  const field = ready?.field;
  const frame = ready?.frame;
  const spotReading =
    ready && field && point ? swellAtMapPoint(field, ready.manifest, point) : undefined;
  const probeReading =
    ready && field && probe ? swellAtMapPoint(field, ready.manifest, probe) : undefined;
  function probeSea(event: MouseEvent<SVGRectElement>) {
    const svg = event.currentTarget.ownerSVGElement;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    markSeaPoint({ x: at.x, y: at.y });
  }
  function markSeaPoint(next: SeaProbe) {
    setProbe(next);
    setProbeOnLand(coast.current?.isPointInFill(new DOMPoint(next.x, next.y)) ?? false);
  }
  function moveSeaPoint(event: KeyboardEvent<SVGRectElement>) {
    const next = moveProbe(probe, event.key, event.shiftKey, IRELAND_MAP_BOX);
    if (next === undefined) return;
    event.preventDefault();
    markSeaPoint(next);
  }
  return (
    <main style={{ maxWidth: 1000, margin: 'auto', padding: '24px 18px' }}>
      <a href="/" style={{ color: t.textSoft }}>
        ← Tonnta
      </a>
      <h1
        style={{
          font: "600 clamp(38px, 7vw, 64px)/1 'Clash Display',sans-serif",
          letterSpacing: '-.03em',
          margin: '28px 0 18px',
        }}
      >
        Ireland <span style={{ color: t.accent }}>·</span> Surf map
      </h1>
      <div
        style={{
          display: 'flex',
          gap: 16,
          flexWrap: 'wrap',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <input
          type="search"
          aria-label="Search Irish surf spots"
          placeholder="Search beaches or regions"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setCluster(undefined);
            setHighlight(undefined);
          }}
          style={{
            minWidth: 0,
            flex: '1 1 270px',
            font: 'inherit',
            color: t.text,
            background: t.surface,
            border: '1px solid ' + t.border,
            padding: '12px 16px',
            borderRadius: 12,
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={only}
            onChange={(event) => {
              setOnly(event.target.checked);
              setCluster(undefined);
              setHighlight(undefined);
            }}
          />{' '}
          Tonnta forecasts only
        </label>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 340px),1fr))',
          gap: 18,
        }}
      >
        <div
          style={{
            position: 'relative',
            background: 'radial-gradient(ellipse at 38% 30%,#234753,#0b1c25)',
            color: '#E8ECEB',
            borderRadius: 20,
            alignSelf: 'start',
          }}
        >
          <svg
            viewBox="0 0 390 486"
            role="group"
            aria-label="Ireland, approximate surf locations"
            style={{ display: 'block', width: '100%', maxHeight: 570 }}
          >
            <defs>
              <pattern id="grid" width="60" height="100" patternUnits="userSpaceOnUse">
                <path d="M60 0H0V100" fill="none" stroke="#88acb5" strokeOpacity=".24" />
              </pattern>
            </defs>
            <clipPath id="map-sea">
              <rect width="390" height="486" rx="20" />
            </clipPath>
            <g clipPath="url(#map-sea)">
              {ready && field && <MapSwellLayer field={field} manifest={ready.manifest} />}
              <rect width="390" height="486" fill="url(#grid)" />
              <rect
                width="390"
                height="486"
                fill="transparent"
                tabIndex={0}
                role="application"
                aria-label="Sea. Arrow keys move the reading point"
                onClick={probeSea}
                onKeyDown={moveSeaPoint}
                onFocus={() => setSeaFocused(true)}
                onBlur={() => setSeaFocused(false)}
                style={{ cursor: field ? 'crosshair' : 'default' }}
              />
              {seaFocused && (
                <rect
                  x="2"
                  y="2"
                  width="386"
                  height="482"
                  rx="18"
                  fill="none"
                  stroke="#ffc26a"
                  strokeWidth="2"
                  pointerEvents="none"
                />
              )}
            </g>
            <path ref={coast} d={irelandCoast} fill="#315653" stroke="#86b9ae" strokeWidth="1.3" />
            <g fill="#c6e2dc" textAnchor="middle" fontFamily="General Sans, sans-serif">
              <text x="202" y="243" fontSize="18" letterSpacing="4">
                ÉIRE
              </text>
              <text x="202" y="263" fontSize="11" letterSpacing="2">
                IRELAND
              </text>
              <text x="352" y="36">
                ↑ N
              </text>
            </g>
            {groups.map(({ x, y, beaches }) => {
              const active = current && beaches.includes(current);
              const label = beaches.map((b) => b.name).join(', ');
              function select() {
                setCluster(beaches);
                setHighlight(beaches[0]);
              }
              return (
                <g
                  role="button"
                  aria-label={label}
                  aria-pressed={Boolean(active)}
                  tabIndex={0}
                  key={label}
                  transform={`translate(${x} ${y})`}
                  onClick={select}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      select();
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <title>{label}</title>
                  <circle r="14" fill="transparent" />
                  <circle
                    r={beaches.length > 1 ? 11 : 6}
                    fill={active ? '#ffc26a' : '#d0eee6'}
                    stroke="#0c2530"
                    strokeWidth="2"
                  />
                  {beaches.length > 1 && (
                    <text textAnchor="middle" y="3.5" fontSize="10" fontWeight="700" fill="#0c2530">
                      {beaches.length}
                    </text>
                  )}
                </g>
              );
            })}
            {probe && (
              <g pointerEvents="none" transform={`translate(${probe.x} ${probe.y})`}>
                <circle r="7" fill="none" stroke="#0c2530" strokeWidth="3.5" />
                <circle r="7" fill="none" stroke="#ffc26a" strokeWidth="1.8" />
              </g>
            )}
            {point && (
              <circle
                cx={point.x}
                cy={point.y}
                r="4"
                stroke="#0C1B22"
                fill="#ffb448"
                pointerEvents="none"
                opacity={
                  groups.some(
                    (g) =>
                      g.beaches.length > 1 &&
                      current &&
                      g.beaches.includes(current) &&
                      Math.hypot(g.x - point.x, g.y - point.y) < 11
                  )
                    ? 0
                    : 1
                }
              />
            )}
          </svg>
          {ready && frame && (
            <div style={{ padding: '4px 18px 10px', display: 'grid', gap: 8, fontSize: 13 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {ready.manifest.tiles.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={swell.tile === name}
                    onClick={() => swell.setTile(name)}
                    style={{
                      font: 'inherit',
                      cursor: 'pointer',
                      padding: '6px 12px',
                      borderRadius: 999,
                      border: '1px solid rgba(214,224,219,.35)',
                      color: swell.tile === name ? '#0c2530' : '#E8ECEB',
                      background: swell.tile === name ? '#d0eee6' : 'transparent',
                    }}
                  >
                    {TILE_LABELS[name]}
                  </button>
                ))}
                <strong style={{ marginLeft: 'auto' }}>{frameLabel(frame)}</strong>
              </div>
              <input
                type="range"
                aria-label="Forecast time"
                aria-valuetext={frameLabel(frame)}
                min={0}
                max={ready.manifest.frames.length - 1}
                value={ready.frameIndex}
                onChange={(event) => swell.setFrameIndex(Number(event.target.value))}
                style={{ width: '100%', accentColor: '#ffc26a' }}
              />
              <div aria-live="polite">
                {ready.load === 'loading' && <div>Loading this forecast time.</div>}
                {ready.load === 'failed' && (
                  <div>
                    This forecast time could not be loaded.
                    <button type="button" onClick={swell.retryFrame} style={RETRY_BUTTON}>
                      Retry
                    </button>
                  </div>
                )}
                {ready.load === 'ready' && current && (
                  <div>
                    Off {current.name}: {swellReadingLine(spotReading)}
                  </div>
                )}
                {ready.load === 'ready' && probe && probeOnLand && (
                  <div>The marked point is on land.</div>
                )}
                {ready.load === 'ready' && probe && !probeOnLand && (
                  <div>At the marked point: {swellReadingLine(probeReading)}</div>
                )}
              </div>
              <div style={{ opacity: 0.8 }}>
                {ready.sample
                  ? 'Sample data, not a forecast.'
                  : 'Open-water model estimates from NOAA GFS-Wave, not breaking waves at the beach.'}{' '}
                Paler water is taller swell. Select the sea for a reading.
              </div>
            </div>
          )}
          {swell.state.status === 'unavailable' && (
            <div role="status" style={{ padding: '4px 18px 10px', fontSize: 13 }}>
              The swell layer could not be loaded.
            </div>
          )}
          <div style={{ padding: '0 18px 16px', fontSize: 13 }}>
            Select a marker to explore nearby breaks. Pins are approximate, not access points.
          </div>
        </div>
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <strong aria-live="polite">
              {results.length} {results.length === 1 ? 'spot' : 'spots'}
            </strong>
            {cluster && (
              <button
                type="button"
                onClick={() => {
                  setCluster(undefined);
                  setHighlight(undefined);
                }}
                style={{
                  background: t.surface,
                  color: t.text,
                  border: '1px solid ' + t.border,
                  padding: 10,
                  borderRadius: 8,
                }}
              >
                Show all matches
              </button>
            )}
          </div>
          {current ? (
            <div
              style={{
                background: t.surface,
                border: '1px solid ' + t.border,
                borderRadius: 16,
                padding: 18,
              }}
            >
              <small style={{ color: t.textSoft }}>{current.region}</small>
              <h2
                style={{
                  fontFamily: "'Clash Display', sans-serif",
                  fontSize: 28,
                  margin: '6px 0 12px',
                }}
              >
                {current.name}
              </h2>
              {current.spotId ? (
                <a
                  href={spotPath(current.spotId)}
                  style={{
                    display: 'inline-block',
                    background: t.accent,
                    color: t.accentContrast,
                    borderRadius: 24,
                    fontWeight: 600,
                    padding: '10px 18px',
                  }}
                >
                  View forecast →
                </a>
              ) : (
                <span>
                  Map only ·{' '}
                  {current.sourceUrl && (
                    <a style={{ color: t.text }} href={current.sourceUrl}>
                      Surf-Forecast guide ↗
                    </a>
                  )}
                </span>
              )}
            </div>
          ) : (
            <p>Try another beach or clear the forecast filter.</p>
          )}
          <div
            key={query + String(only) + String(cluster?.[0]?.name)}
            style={{ maxHeight: 374, overflowY: 'auto', marginTop: 12 }}
          >
            {results.map((beach) => (
              <button
                type="button"
                key={beach.name + beach.region}
                aria-pressed={beach === current}
                onClick={() => setHighlight(beach)}
                style={{
                  display: 'flex',
                  textAlign: 'left',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  width: '100%',
                  background: beach === current ? t.accentSoftBg : 'transparent',
                  color: t.text,
                  font: 'inherit',
                  cursor: 'pointer',
                  padding: '12px 10px',
                  border: 0,
                  borderBottom: '1px solid ' + t.border,
                }}
              >
                <span>
                  <b>{beach.name}</b>
                  <br />
                  <small style={{ color: t.textSoft }}>{beach.region}</small>
                </span>
                <small>{beach.spotId ? 'Forecast' : 'Map only'}</small>
              </button>
            ))}
          </div>
        </div>
      </div>
      <p style={{ fontSize: 13, color: t.textSoft }}>
        Coastline from Natural Earth · Locations from Tonnta and{' '}
        <a
          style={{ color: 'inherit' }}
          href="https://www.surf-forecast.com/countries/Ireland/breaks"
        >
          Surf-Forecast
        </a>
        .
      </p>
    </main>
  );
}
