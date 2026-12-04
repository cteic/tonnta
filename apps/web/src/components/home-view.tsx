'use client';

import { useRef, useState } from 'react';

import type { DarkHeroProps, SpotConditions } from '@tonnta/web-conditions';
import {
  BuoyCard,
  DarkHero,
  DarkHeroCopy,
  DayStrip,
  SeaHero,
  SunCard,
  TideCard,
  Warnings,
  useLiveConditions,
} from '@tonnta/web-conditions';
import { ThemePicker, useAppTheme } from '@tonnta/web-shell';

import { AlertCard } from '@/components/alert-card';
import { HourlyTimeline } from '@/components/hourly-timeline';
import type { SwipeDay } from '@/components/hourly-timeline';
import { SpotSwitcher } from '@/components/spot-switcher';
import { useForecastCapture } from '@/components/use-forecast-capture';
import { APP_IDENTITY } from '@/lib/spot-links';
import { CairtHero } from '@/themes/cairt/cairt-hero';
import { EiriHero } from '@/themes/eiri/eiri-hero';
import { PostaerHero } from '@/themes/postaer/postaer-hero';

interface HomeViewProps {
  conditions: SpotConditions;
  showLegacyCards?: boolean;
}

/**
 * The surf site shows facts and lets the surfer decide. The verdict engine
 * still runs underneath to pick a board, but no verdict word, reason or
 * verdict colour reaches the page. The board shows as a plain tag.
 */
export function HomeView({
  conditions: initialConditions,
  showLegacyCards = false,
}: HomeViewProps) {
  const conditions = useLiveConditions(initialConditions);
  const forecastCaptureFailed = useForecastCapture(initialConditions);
  const identity = APP_IDENTITY;
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const { spot } = conditions;
  const [swipeDay, setSwipeDay] = useState<SwipeDay>();
  const touchStart = useRef<{ x: number; y: number } | undefined>(undefined);
  // No current hour means no board: never carry a tag over from stale data.
  const board = conditions.currentHour === undefined ? undefined : conditions.now.board;
  const forecast = (
    <div
      data-tonnta-forecast
      style={{
        maxWidth: 720,
        margin: '0 auto',
        padding: 'clamp(12px, 2vw, 20px) 24px 0',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 10,
      }}
    >
      <Warnings warnings={conditions.warnings} />
      <HourlyTimeline
        key={spot.id}
        hours={conditions.hours}
        tides={conditions.tides}
        tidePredictions={conditions.tidePredictions}
        timezone={spot.timezone}
        tideStation={spot.tideStationId}
        loadedAt={conditions.loadedAt}
        swipeDay={swipeDay}
      />
    </div>
  );
  let surfHero = <SeaHero board={board} hour={conditions.currentHour} spotName={spot.name} />;
  if (theme.hero === 'eiri') {
    surfHero = (
      <EiriHero
        board={board}
        spotName={spot.name}
        hour={conditions.currentHour}
        buoy={conditions.buoy}
        nextTide={conditions.tides[0]}
        asOf={conditions.loadedAt}
        forecast={forecast}
        latitude={spot.latitude}
        longitude={spot.longitude}
        timezone={spot.timezone}
      />
    );
  }
  if (theme.hero === 'cairt') {
    surfHero = (
      <CairtHero board={board} hour={conditions.currentHour} buoy={conditions.buoy} spot={spot} />
    );
  }
  if (theme.hero === 'postaer') {
    surfHero = <PostaerHero spot={spot} board={board} hour={conditions.currentHour} />;
  }

  const { headline } = conditions;
  let hero = surfHero;
  if (headline.kind === 'dark') {
    const darkProps: DarkHeroProps = {
      spot,
      mode: 'surf',
      sunrise: headline.sunrise,
      firstLightTime: headline.firstLight?.hour.time,
      surfHour: headline.firstLight?.hour,
    };
    // Éirí keeps its sky and moon after dark; the words are the same in every theme.
    hero =
      theme.hero === 'eiri' ? (
        <EiriHero
          spotName={spot.name}
          hour={conditions.currentHour}
          latitude={spot.latitude}
          longitude={spot.longitude}
          timezone={spot.timezone}
          asOf={conditions.loadedAt}
          forecast={forecast}
          night={<DarkHeroCopy {...darkProps} />}
        />
      ) : (
        <DarkHero {...darkProps} />
      );
  }

  if (headline.kind === 'none') {
    hero = (
      <header style={{ maxWidth: 720, margin: '0 auto', padding: '24px' }}>
        <h1>Current conditions unavailable</h1>
        <p>
          Waves, wind and board for this hour: Unknown. The forecast for this hour did not load.
          Reload to check for updates.
        </p>
      </header>
    );
  }

  const forecastInHero = theme.hero === 'eiri' && headline.kind !== 'none';

  return (
    <>
      <div style={{ background: tokens.nav }}>
        <nav
          style={{
            maxWidth: 720,
            margin: '0 auto',
            padding: '28px 24px 16px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span
              style={{
                fontFamily: "'Clash Display', sans-serif",
                fontWeight: 600,
                fontSize: 22,
                letterSpacing: -0.5,
              }}
            >
              {identity.name}
              <span style={{ color: tokens.accent }}>.</span>
            </span>
            <span
              style={{
                fontFamily: "'Spline Sans Mono', monospace",
                fontSize: 12,
                color: tokens.textSoft,
              }}
            >
              {identity.label} · {spot.name} · {spot.region}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <SpotSwitcher activeSpotId={spot.id} />
            <ThemePicker />
          </div>
        </nav>
      </div>

      <main>
        <div
          style={forecastInHero ? undefined : { touchAction: 'pan-y pinch-zoom' }}
          onTouchStart={(event) => {
            const touch = event.touches[0];
            const target = event.target;
            touchStart.current =
              event.touches.length === 1 &&
              touch !== undefined &&
              !(
                target instanceof Element &&
                target.closest('a,button,input,summary,[data-tonnta-forecast]')
              )
                ? { x: touch.clientX, y: touch.clientY }
                : undefined;
          }}
          onTouchCancel={() => {
            touchStart.current = undefined;
          }}
          onTouchEnd={(event) => {
            const start = touchStart.current;
            const touch = event.changedTouches[0];
            touchStart.current = undefined;
            if (start === undefined || touch === undefined || event.touches.length > 0) return;
            const dx = touch.clientX - start.x;
            const dy = touch.clientY - start.y;
            if (Math.abs(dx) >= 45 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
              setSwipeDay({ step: dx < 0 ? 1 : -1 });
            }
          }}
        >
          {hero}
        </div>
        {forecastInHero ? null : forecast}

        <div
          style={{
            maxWidth: 720,
            margin: '0 auto',
            padding: '28px 24px 8px',
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: 16,
          }}
        >
          <section style={{ padding: 16, border: `1px solid ${tokens.border}`, borderRadius: 12 }}>
            <p style={{ margin: '0 0 8px', fontSize: 14, color: tokens.textSoft }}>
              These are regional sea estimates, not measured breaking waves at {spot.name}. This is
              information, not advice: you decide whether to surf.{' '}
              <a href="/about" style={{ color: tokens.accent }}>
                About this information
              </a>
            </p>
            <a href={`/log?spot=${encodeURIComponent(spot.id)}`} style={{ color: tokens.accent }}>
              Been to the beach? Add a quick check
            </a>
            <p style={{ margin: '8px 0 0', fontSize: 12, color: tokens.textSubtle }}>
              Save what you saw and whether it was good enough for you. Private on this device. No
              automatic forecast changes.
            </p>
            {forecastCaptureFailed ? (
              <p role="status" style={{ margin: '8px 0 0', fontSize: 12, color: tokens.textSoft }}>
                This device could not save the forecast comparison. You can still record a beach
                check without a matching forecast.
              </p>
            ) : null}
          </section>
          {showLegacyCards ? (
            <>
              <details>
                <summary style={{ cursor: 'pointer', paddingBlock: 8 }}>Daylight summary</summary>
                <DayStrip days={conditions.dayFacts} spot={spot} />
              </details>
              {conditions.buoy !== undefined || spot.buoyStationId !== undefined ? (
                <BuoyCard buoy={conditions.buoy} spot={spot} />
              ) : null}
              <TideCard tides={conditions.tides} spot={spot} />
              <SunCard at={conditions.loadedAt} spot={spot} />
              <AlertCard spotId={spot.id} />
            </>
          ) : (
            <AlertCard spotId={spot.id} manageOnly />
          )}
        </div>
      </main>
    </>
  );
}
