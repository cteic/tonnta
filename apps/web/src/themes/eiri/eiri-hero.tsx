'use client';

import type { ReactNode } from 'react';
import { useEffect, useId, useState } from 'react';

import {
  beachLandmark,
  buoyChip,
  COAST_HEIGHT,
  DISC_DIAMETER_PX,
  discLiftPx,
  discTopPx,
  forecastWeather,
  HORIZON_FADE_PX,
  moonCraterCircles,
  moonLitPath,
  moonPhaseLabel,
  nextTideAfter,
  placeStars,
  skyAboveHorizon,
  skyClockFor,
  skyFromUrl,
  skyTextBackdrop,
  solarScene,
  surfChips,
  tideChip,
} from '@tonnta/data';
import type { MoonPhase, SolarScene, SurfChip } from '@tonnta/data';
import type { Board, BuoyObservation, HourlyConditions, TideEvent } from '@tonnta/types';
import { boardTag, SeaBands, surfHourFacts } from '@tonnta/web-conditions';
import type { ThemeTokens } from '@tonnta/web-shell';
import { useAppTheme } from '@tonnta/web-shell';

import { Coast, WeatherSky } from './coast';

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
  spotId: string;
  hour?: HourlyConditions | undefined;
  buoy?: BuoyObservation | undefined;
  /** The tide turns; the hero shows the first one still to come on its own clock. */
  tides?: TideEvent[] | undefined;
  latitude: number;
  longitude: number;
  timezone: string;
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

/** End-to-end builds read `?sky=night`, `?sky=day` or `?sky=<UTC instant>`, as the app does. */
const E2E_BUILD = process.env.NEXT_PUBLIC_E2E === '1';

function useScene(latitude: number, longitude: number) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [pinnedSky, setPinnedSky] = useState<Date | undefined>();

  useEffect(() => {
    const pinned = E2E_BUILD
      ? skyClockFor(skyFromUrl(window.location.href), Date.now(), latitude, longitude)
      : undefined;
    setPinnedSky(pinned === undefined ? undefined : new Date(pinned));
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [latitude, longitude]);

  // A pinned sky moves the sky alone; the chips keep the real time, as in the app.
  return { scene: solarScene(pinnedSky ?? now, latitude, longitude), now: now.getTime() };
}

/** The moon is drawn a little smaller than the sun, as before. */
const MOON_SIZE = DISC_DIAMETER_PX.moon;

/**
 * Tonight's moon, the same face the app draws: a dark disc with a faint rim, so
 * even a new moon shows, then the lit part in this phase with its craters.
 */
function MoonFace({ moon }: { moon: MoonPhase }) {
  const centre = MOON_SIZE / 2;
  const radius = centre - 0.5;
  const lit = moonLitPath(centre, centre, radius, moon);
  // useId can contain characters a url(#id) reference cannot.
  const clipId = `moon-lit-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg
      width={MOON_SIZE}
      height={MOON_SIZE}
      viewBox={`0 0 ${MOON_SIZE} ${MOON_SIZE}`}
      data-moon-phase={moon.name}
      style={{ display: 'block' }}
    >
      <circle
        cx={centre}
        cy={centre}
        r={radius}
        fill="#1E2836"
        stroke="rgba(233, 237, 242, 0.28)"
      />
      {lit === '' ? null : (
        <>
          <defs>
            <clipPath id={clipId}>
              <path d={lit} />
            </clipPath>
          </defs>
          <path d={lit} fill="#E9EDF2" />
          <g clipPath={`url(#${clipId})`}>
            {moonCraterCircles(centre, centre, radius).map((crater) => (
              <circle
                key={`${crater.cx}-${crater.cy}`}
                cx={crater.cx}
                cy={crater.cy}
                r={crater.r}
                fill="#B7C1CE"
                opacity={0.8}
              />
            ))}
          </g>
        </>
      )}
    </svg>
  );
}

function NightStars({ scene }: { scene: SolarScene }) {
  if (scene.disc !== 'moon') return null;
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {placeStars(scene.phase, 100, 100).map((star) => (
        <span
          key={star.key}
          className="tonnta-star"
          data-testid="eiri-star"
          style={{
            position: 'absolute',
            left: `${star.left}%`,
            top: `${star.top}%`,
            width: star.size,
            height: star.size,
            borderRadius: '50%',
            background: `rgba(238, 243, 255, ${star.peak})`,
            animationDuration: `${star.periodMs}ms`,
            animationDelay: `-${star.delayMs}ms`,
          }}
        />
      ))}
    </div>
  );
}

/** Text on the water below the horizon, which is dark in every phase. */
const WATER_TEXT = '#EDEDE2';
const WATER_TEXT_MUTED = 'rgba(214, 224, 219, 0.8)';

function GlassChip({ value, label }: { value: string; label: string }) {
  return (
    <div
      style={{
        textAlign: 'center',
        padding: '10px 6px 9px',
        borderRadius: 14,
        background: 'rgba(10, 28, 33, 0.42)',
        border: '1px solid rgba(214, 228, 224, 0.16)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
    >
      <b
        style={{
          display: 'block',
          fontFamily: "'Clash Display', sans-serif",
          fontWeight: 600,
          fontSize: 19,
          color: WATER_TEXT,
        }}
      >
        {value}
      </b>
      <span
        style={{
          fontSize: 10,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
          color: WATER_TEXT_MUTED,
        }}
      >
        {label}
      </span>
    </div>
  );
}

interface SceneProps {
  scene: SolarScene;
}

interface SkyDiscProps extends SceneProps {
  veiled: boolean;
}

/** The sun or the moon, lifted above the horizon by its altitude. */
function SkyDisc({ scene, veiled }: SkyDiscProps) {
  const moonlit = scene.disc === 'moon';
  return (
    <div
      aria-hidden
      data-testid="eiri-disc"
      data-disc={scene.disc}
      style={{
        position: 'absolute',
        left: scene.phase === 'day' ? '76%' : '50%',
        bottom: discLiftPx(scene),
        visibility: moonlit && discTopPx(scene) <= 0 ? 'hidden' : undefined,
        width: DISC_DIAMETER_PX[scene.disc],
        height: DISC_DIAMETER_PX[scene.disc],
        transform: 'translateX(-50%)',
        borderRadius: '50%',
        background: scene.disc === 'sun' ? '#FFE3AD' : 'transparent',
        filter: scene.disc === 'sun' ? 'blur(0.5px)' : undefined,
        boxShadow:
          scene.disc === 'sun'
            ? `0 0 ${24 + scene.glow * 30}px ${6 + scene.glow * 8}px rgba(255, 210, 140, ${
                0.3 + scene.glow * 0.4
              })`
            : `0 0 18px 4px rgba(220, 228, 240, ${0.1 + scene.moon.illumination * 0.3})`,
        opacity: (scene.phase === 'day' ? 0.55 : 1) * (veiled ? 0.25 : 1),
      }}
    >
      {scene.disc === 'moon' ? <MoonFace moon={scene.moon} /> : null}
    </div>
  );
}

interface LandmarkProps extends SkyDiscProps {
  landmark: NonNullable<ReturnType<typeof beachLandmark>>;
}

function Landmark({ landmark, scene, veiled }: LandmarkProps) {
  const moonlit = scene.disc === 'moon';
  return (
    <svg
      aria-hidden
      data-landmark={landmark.name}
      viewBox="0 0 180 52"
      style={{
        position: 'absolute',
        bottom: 0,
        [landmark.side]: 0,
        width: 'min(39%, 195px)',
        display: 'block',
        opacity: veiled ? 0.58 : 0.87,
      }}
    >
      <path d={landmark.path} fillRule="evenodd" fill={moonlit ? '#040c16' : scene.water} />
    </svg>
  );
}

interface TextBackdropProps {
  backdrop: ReturnType<typeof skyTextBackdrop>;
}

/** A wash behind the words, for skies the text would not read on. */
function TextBackdrop({ backdrop }: TextBackdropProps) {
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        opacity: backdrop.opacity,
        background: `linear-gradient(${backdrop.colour} calc(100% - 70px), transparent calc(100% - 12px))`,
      }}
    />
  );
}

type HorizonProps = SceneProps;

/** The horizon: a fade into the water at night, a lit line with its glow by day. */
function Horizon({ scene }: HorizonProps) {
  const moonlit = scene.disc === 'moon';
  return moonlit ? (
    <div
      aria-hidden
      data-testid="night-horizon"
      style={{
        position: 'absolute',
        inset: 'auto 0 0',
        height: HORIZON_FADE_PX,
        background: `linear-gradient(transparent, ${scene.water} 90%)`,
      }}
    />
  ) : (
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
  );
}

interface DayWordsProps extends SceneProps {
  spotName: string;
  facts: ReturnType<typeof surfHourFacts>;
  tag: string | undefined;
  tokens: ThemeTokens;
}

function DayWords({ scene, spotName, facts, tag, tokens }: DayWordsProps) {
  return (
    <div className="tonnta-surface-in" style={{ textAlign: 'center', marginTop: 10 }}>
      <p
        style={{
          margin: 0,
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          color: scene.phase === 'day' ? scene.text : '#FFE0AA',
        }}
      >
        Tonnta · Waves now
      </p>
      <h1
        style={{
          margin: '2px 0 0',
          fontFamily: "'Clash Display', sans-serif",
          fontWeight: 600,
          fontSize: 'clamp(60px, 20vw, 76px)',
          lineHeight: 1,
          letterSpacing: '-0.015em',
          color: scene.text,
          textShadow: `0 0 60px rgba(232, 163, 61, ${(0.2 + scene.glow * 0.25).toFixed(2)})`,
        }}
      >
        <span className="tonnta-visually-hidden">{spotName} surf conditions: waves </span>
        {facts.waveHeight}
      </h1>
      <p
        style={{
          margin: '10px auto 0',
          maxWidth: 300,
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
              background: tokens.accent,
              color: tokens.accentContrast,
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
  );
}

interface SkyLabelsProps extends SceneProps {
  weather: ReturnType<typeof forecastWeather>;
}

function SkyLabels({ scene, weather }: SkyLabelsProps) {
  const moonlit = scene.disc === 'moon';
  return (
    <div style={{ marginTop: 12 }}>
      {' '}
      {weather && (
        <div className="coast-label" style={{ color: scene.text }}>
          Forecast · {weather.label}
        </div>
      )}
      {moonlit && (
        <div className="coast-label" style={{ color: scene.text }}>
          {moonPhaseLabel(scene.moon)}
        </div>
      )}
    </div>
  );
}

interface WaterFactsProps {
  hour: HourlyConditions | undefined;
  facts: ReturnType<typeof surfHourFacts>;
  /** The buoy and next-tide chips, each missing when there is no reading. */
  extraChips: (SurfChip | undefined)[];
}

function WaterFacts({ hour, facts, extraChips }: WaterFactsProps) {
  return (
    <div
      style={{
        position: 'relative',
        zIndex: 2,
        maxWidth: 720,
        margin: '0 auto',
        padding: '12px 12px 0',
      }}
    >
      {hour !== undefined ? (
        <p
          style={{
            margin: '0 0 12px',
            textAlign: 'center',
            fontFamily: "'Spline Sans Mono', monospace",
            fontSize: 11,
            letterSpacing: '0.06em',
            color: WATER_TEXT,
          }}
        >
          wind {facts.windSpeed} {facts.windDirection} · {facts.windState}
        </p>
      ) : null}
      <div className="coast-chips">
        {hour === undefined
          ? null
          : surfChips(hour).map((chip) => (
              <GlassChip key={chip.label} value={chip.value} label={chip.label} />
            ))}
        {extraChips.map((chip) =>
          chip === undefined ? null : (
            <GlassChip key={chip.label} value={chip.value} label={chip.label} />
          )
        )}
      </div>
    </div>
  );
}

export function EiriHero({
  board,
  spotName,
  spotId,
  hour,
  buoy,
  tides = [],
  latitude,
  longitude,
  timezone,
  night,
}: EiriHeroProps) {
  const { theme } = useAppTheme();
  const { scene, now } = useScene(latitude, longitude);
  const landmark = beachLandmark(spotId);
  const weather = forecastWeather(hour?.weatherCode);
  const veiled = weather !== undefined && weather.sky !== 'clear' && weather.sky !== 'partial';
  const backdrop = skyTextBackdrop(scene, veiled);
  const moonlit = scene.disc === 'moon';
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
        paddingBottom: COAST_HEIGHT,
        maxWidth: 720,
        margin: '0 auto',
        borderRadius: 12,
        width: 'calc(100% - 32px)',
      }}
    >
      {/* sky: ends at the horizon, so a low sun or moon sits clear of the stat chips */}
      <div
        style={{
          position: 'relative',
          overflow: 'hidden',
          background: skyGradient(scene),
          isolation: 'isolate',
        }}
      >
        {!veiled && <NightStars scene={scene} />}
        {/* sun / moon */}
        <SkyDisc scene={scene} veiled={veiled} />
        {landmark && <Landmark landmark={landmark} scene={scene} veiled={veiled} />}
        <WeatherSky weather={weather} night={moonlit} />
        <TextBackdrop backdrop={backdrop} />
        {/* horizon line + glow */}
        <Horizon scene={scene} />

        <div
          style={{
            position: 'relative',
            zIndex: 2,
            maxWidth: 720,
            margin: '0 auto',
            // keep the words clear of the disc, however high the sun climbs
            padding: `10px 12px max(70px, ${discTopPx(scene) + 12}px)`,
          }}
        >
          {night !== undefined ? (
            <div className="tonnta-surface-in" style={{ marginTop: 10 }}>
              {night}
            </div>
          ) : (
            <DayWords
              scene={scene}
              spotName={spotName}
              facts={facts}
              tag={tag}
              tokens={theme.tokens}
            />
          )}
          <SkyLabels scene={scene} weather={weather} />
        </div>
      </div>

      {night !== undefined ? null : (
        <WaterFacts
          hour={hour}
          facts={facts}
          extraChips={[buoyChip(buoy, now), tideChip(nextTideAfter(tides, now), timezone)]}
        />
      )}

      <div aria-hidden className="coast-bands" style={{ height: COAST_HEIGHT }}>
        <SeaBands hour={hour} colour={seaColour} />
      </div>
      <Coast hour={hour} night={moonlit} weather={weather} />
    </header>
  );
}
