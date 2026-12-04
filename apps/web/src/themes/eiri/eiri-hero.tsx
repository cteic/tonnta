'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

import { discLiftPx, skyAboveHorizon, surfChips } from '@tonnta/data';
import type { SolarScene } from '@tonnta/data';
import type { Board, BuoyObservation, HourlyConditions, TideEvent } from '@tonnta/types';
import { SeaBands, SeaStateLabel } from '@tonnta/web-conditions';
import { boardTag, formatHour, surfHourFacts } from '@tonnta/web-conditions';
import { useAppTheme } from '@tonnta/web-shell';

import { daylightDiscOpacity, eiriLocalClock, eiriSolarScene, skyWeather } from './eiri-sky';
import styles from './eiri-weather.module.css';

/**
 * Éirí — the dawn window. The hero paints the sky for this minute at the
 * spot: real solar altitude drives the gradient, the disc and the glow.
 * The wave height floats above the horizon; the living sea bands roll below it,
 * tinted by the current light. Chrome dissolves; the sea does the talking.
 * After dark the same sky and moon sit behind the night screen's words.
 */

interface EiriHeroProps {
  /** The board the engine picked for this hour, shown as a plain tag. */
  board?: Board | undefined;
  spotName: string;
  hour?: HourlyConditions | undefined;
  buoy?: BuoyObservation | undefined;
  nextTide?: TideEvent | undefined;
  latitude: number;
  longitude: number;
  timezone: string;
  asOf: number;
  forecast: ReactNode;
  /** After dark: the night screen's words, drawn on this sky in place of the facts. */
  night?: ReactNode | undefined;
}

/** The shared sky stops as a CSS gradient, top to horizon. */
function skyGradient(scene: SolarScene): string {
  const css = skyAboveHorizon(scene).map(
    (stop) => `${stop.colour} ${Math.round(stop.offset * 100)}%`
  );
  return `linear-gradient(180deg, ${css.join(', ')})`;
}

function useLocalTime(asOf: number): Date {
  const [now, setNow] = useState<number>();

  useEffect(() => {
    let interval: number | undefined;
    const boundary = window.setTimeout(
      () => {
        setNow(Date.now());
        interval = window.setInterval(() => setNow(Date.now()), 60_000);
      },
      60_000 - (Date.now() % 60_000)
    );
    return () => {
      window.clearTimeout(boundary);
      window.clearInterval(interval);
    };
  }, []);

  return new Date(Math.max(now ?? asOf, asOf));
}

function LocalClock({ at, timezone, colour }: { at: Date; timezone: string; colour: string }) {
  return (
    <time
      data-testid="eiri-clock"
      dateTime={at.toISOString()}
      style={{
        color: colour,
        font: "11px 'Spline Sans Mono', monospace",
        fontVariantNumeric: 'tabular-nums',
        letterSpacing: '.04em',
        textTransform: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      {eiriLocalClock(at, timezone)} local
    </time>
  );
}

/** Light, scenery-only effects that never cover controls or change the forecast. */
function WeatherLayer({ code, dark }: { code?: number | undefined; dark: boolean }) {
  const visual = skyWeather(code);
  if (visual === undefined) return null;
  return (
    <div aria-hidden className={styles.air} data-weather={visual} data-dark={dark}>
      <svg
        className={styles.cloud}
        viewBox="0 0 600 200"
        preserveAspectRatio="xMidYMin slice"
        focusable="false"
      >
        <path
          fill="currentColor"
          opacity=".74"
          d="M-23 67c26-20 59-23 102-17 20-23 66-37 113-23 26-9 57-3 72 8 38 1 57 11 67 19-87 1-119 12-182 13Z"
        />
        <path
          fill="currentColor"
          opacity=".66"
          d="M298 105c17-17 43-25 72-22 26-20 78-22 108-6 28-8 71 0 88 16 31 1 53 6 69 14-50 13-145 8-188 6Z"
        />
        <path
          fill="currentColor"
          opacity=".42"
          d="M-30 143c37-14 56-13 87-10 44-15 93-15 138 0 35 1 58 6 77 13-103 6-192 9-302-3Z"
        />
      </svg>
      {visual === 'rain' || visual === 'snow' ? <div className={styles.precipitation} /> : null}
    </div>
  );
}

function GlassChip({ value, label, scene }: { value: string; label: string; scene: SolarScene }) {
  const dark = scene.phase === 'day';
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        textAlign: 'center',
        padding: '8px 4px 7px',
        borderRadius: 14,
        background: dark ? 'rgba(240, 246, 244, 0.5)' : 'rgba(10, 28, 33, 0.42)',
        border: `1px solid ${dark ? 'rgba(15, 34, 41, 0.2)' : 'rgba(214, 228, 224, 0.16)'}`,
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
    >
      <b
        style={{
          display: 'block',
          fontFamily: "'Clash Display', sans-serif",
          fontWeight: 600,
          fontSize: 'clamp(15px, 4vw, 19px)',
          color: scene.text,
        }}
      >
        {value}
      </b>
      <span
        style={{
          fontSize: 9.5,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: scene.textMuted,
        }}
      >
        {label}
      </span>
    </div>
  );
}

export function EiriHero({
  board,
  spotName,
  hour,
  buoy,
  nextTide,
  latitude,
  longitude,
  timezone,
  asOf,
  forecast,
  night,
}: EiriHeroProps) {
  const { theme } = useAppTheme();
  const localTime = useLocalTime(asOf);
  const scene = eiriSolarScene(localTime, latitude, longitude);
  const opacity = scene.disc === 'sun' ? daylightDiscOpacity(hour?.weatherCode) : 1;
  const facts = surfHourFacts(hour);
  const tag = boardTag(board);
  // One sea colour whatever the forecast: the bands show the sea, not a judgement.
  const seaColour = theme.tokens.sea.maybe;

  return (
    <header
      data-testid={night === undefined ? 'eiri-hero' : 'dark-hero'}
      style={{
        position: 'relative',
        overflow: 'hidden',
        background: scene.water,
      }}
    >
      {/* sky: ends at the horizon, so a low sun or moon sits clear of the stat chips */}
      <div
        style={{
          position: 'relative',
          background: skyGradient(scene),
          touchAction: 'pan-y pinch-zoom',
        }}
      >
        {/* sun / moon */}
        <div
          aria-hidden
          data-testid="eiri-disc"
          data-disc={scene.disc}
          data-solar-altitude={scene.altitudeDeg.toFixed(2)}
          style={{
            position: 'absolute',
            left:
              scene.phase === 'day' ? 'min(calc(100% - 24px), max(76%, calc(50% + 118px)))' : '50%',
            bottom: `min(${discLiftPx(scene)}px, 68%)`,
            width: scene.disc === 'sun' ? 46 : 30,
            height: scene.disc === 'sun' ? 46 : 30,
            transform: 'translateX(-50%)',
            borderRadius: '50%',
            background: scene.disc === 'sun' ? '#FFE3AD' : '#E9EDF2',
            filter: 'blur(0.5px)',
            boxShadow:
              scene.disc === 'sun'
                ? `0 0 ${24 + scene.glow * 30}px ${6 + scene.glow * 8}px rgba(255, 210, 140, ${
                    0.3 + scene.glow * 0.4
                  })`
                : '0 0 18px 4px rgba(220, 228, 240, 0.35)',
            opacity,
          }}
        />
        <WeatherLayer code={hour?.weatherCode} dark={scene.disc === 'moon'} />
        {/* horizon line + glow */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 1,
            zIndex: 1,
            background: 'rgba(255, 236, 200, 0.9)',
            boxShadow: `0 0 ${18 + scene.glow * 26}px ${2 + scene.glow * 6}px rgba(232, 163, 61, ${
              0.15 + scene.glow * 0.45
            })`,
            opacity: 0.35 + scene.glow * 0.65,
          }}
        />

        <div
          style={{
            position: 'relative',
            zIndex: 2,
            maxWidth: 720,
            margin: '0 auto',
            padding: 'clamp(18px, 3vw, 30px) 24px clamp(46px, 9.5vw, 96px)',
          }}
        >
          {night !== undefined ? (
            <div className="tonnta-surface-in" style={{ marginTop: 'clamp(10px, 2.6vw, 26px)' }}>
              <LocalClock at={localTime} timezone={timezone} colour={scene.textMuted} />
              {night}
            </div>
          ) : (
            <div
              className="tonnta-surface-in"
              style={{ textAlign: 'center', marginTop: 'clamp(10px, 2.6vw, 26px)' }}
            >
              <p
                style={{
                  margin: 0,
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: '0.3em',
                  textTransform: 'uppercase',
                  color: scene.text,
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  gap: '3px 12px',
                }}
              >
                <span>Tonnta · Waves now</span>
                <LocalClock at={localTime} timezone={timezone} colour={scene.textMuted} />
              </p>
              <h1
                style={{
                  margin: '2px 0 0',
                  fontFamily: "'Clash Display', sans-serif",
                  fontWeight: 600,
                  fontSize: 'clamp(60px, 16vw, 104px)',
                  lineHeight: 1,
                  letterSpacing: '-0.015em',
                  color: scene.text,
                  textShadow: `0 0 60px rgba(232, 163, 61, ${(0.2 + scene.glow * 0.25).toFixed(2)})`,
                }}
              >
                <span className="tonnta-visually-hidden">{spotName} surf conditions: waves </span>
                {facts.waveHeight}
              </h1>
              <SeaStateLabel
                hour={hour}
                wordStyle={{
                  margin: '6px 0 0',
                  fontFamily: "'Clash Display', sans-serif",
                  fontWeight: 600,
                  fontSize: 'clamp(24px, 7vw, 32px)',
                  lineHeight: 1.1,
                  color: scene.text,
                }}
                ruleStyle={{
                  marginTop: 2,
                  fontFamily: "'Spline Sans Mono', monospace",
                  fontWeight: 400,
                  fontSize: 11,
                  letterSpacing: '0.06em',
                  color: scene.textMuted,
                }}
              />
              <p
                style={{
                  margin: '10px auto 0',
                  maxWidth: '32ch',
                  fontFamily: "'Spline Sans Mono', monospace",
                  fontSize: 13,
                  lineHeight: 1.5,
                  color: scene.textMuted,
                }}
              >
                period {facts.wavePeriod} · gusts {facts.windGust} · sea {facts.seaTemp}
              </p>
              {tag !== undefined ? (
                <p style={{ margin: '16px 0 0', fontSize: 12, color: scene.textMuted }}>
                  Board{' '}
                  <em
                    style={{
                      fontStyle: 'normal',
                      marginLeft: 6,
                      background: theme.tokens.accent,
                      color: theme.tokens.accentContrast,
                      fontFamily: "'Clash Display', sans-serif",
                      fontWeight: 600,
                      fontSize: 14,
                      padding: '8px 18px',
                      borderRadius: 999,
                    }}
                  >
                    {tag}
                  </em>
                </p>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <div
        data-testid="eiri-sea-stage"
        style={{
          position: 'relative',
          isolation: 'isolate',
          paddingBottom: 'clamp(20px, 5vw, 48px)',
        }}
      >
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: '0 0 auto',
            height: 'min(100%, 270px)',
            pointerEvents: 'none',
          }}
        >
          <SeaBands hour={hour} colour={seaColour} />
        </div>
        {night !== undefined ? null : (
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              maxWidth: 720,
              margin: '0 auto',
              padding: '6px 24px 0',
              touchAction: 'pan-y pinch-zoom',
            }}
          >
            {hour !== undefined ? (
              <p
                style={{
                  margin: '0 0 8px',
                  textAlign: 'center',
                  fontFamily: "'Spline Sans Mono', monospace",
                  fontSize: 11,
                  letterSpacing: '0.06em',
                  color: 'rgba(242, 247, 241, 0.85)',
                }}
              >
                wind {facts.windSpeed} {facts.windDirection} · {facts.windState}
              </p>
            ) : null}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 55px), 1fr))',
                gap: 6,
              }}
            >
              {hour === undefined
                ? null
                : surfChips(hour).map((chip) => (
                    <GlassChip
                      key={chip.label}
                      value={chip.value}
                      label={chip.label}
                      scene={scene}
                    />
                  ))}
              {buoy?.waveHeightM !== undefined ? (
                <GlassChip
                  value={buoy.waveHeightM.toFixed(2)}
                  label={`${buoy.stationId} live`}
                  scene={scene}
                />
              ) : null}
              {nextTide !== undefined ? (
                <GlassChip
                  value={formatHour(nextTide.time, timezone)}
                  label={`${nextTide.kind} tide`}
                  scene={scene}
                />
              ) : null}
            </div>
          </div>
        )}

        <div style={{ position: 'relative', zIndex: 2 }}>{forecast}</div>
      </div>
    </header>
  );
}
