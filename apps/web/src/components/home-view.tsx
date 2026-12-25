'use client';

import type { CSSProperties } from 'react';

import Link from 'next/link';

import { isForecastFresh, surfNotices } from '@tonnta/data';
import type { DarkHeroProps, PublicSpotConditions } from '@tonnta/web-conditions';
import {
  BuoyCard,
  DarkHero,
  DarkHeroCopy,
  DayStrip,
  SeaHero,
  SunCard,
  TideCard,
  useLiveConditions,
  Warnings,
} from '@tonnta/web-conditions';
import { useAppTheme } from '@tonnta/web-shell';

import { AlertCard } from '@/components/alert-card';
import { SiteHeader } from '@/components/site-header';
import { useForecastCapture } from '@/components/use-forecast-capture';
import { CairtHero } from '@/themes/cairt/cairt-hero';
import { EiriHero } from '@/themes/eiri/eiri-hero';
import { PostaerHero } from '@/themes/postaer/postaer-hero';

const UNAVAILABLE_HEADER: CSSProperties = { maxWidth: 720, margin: '0 auto', padding: '24px' };
const NOTICES: CSSProperties = { maxWidth: 720, margin: '0 auto', padding: '0 24px 16px' };
const SECTIONS: CSSProperties = {
  maxWidth: 720,
  margin: '0 auto',
  padding: '16px 16px 8px',
  display: 'grid',
  gap: 16,
};
const DISCLAIMER: CSSProperties = { margin: 0, fontSize: 13 };
const BEACH_CHECK: CSSProperties = { padding: 16, borderRadius: 12 };
const BEACH_CHECK_NOTE: CSSProperties = { margin: '8px 0 0', fontSize: 12 };

interface HomeViewProps {
  conditions: PublicSpotConditions;
}

/**
 * The surf site shows facts and lets the surfer decide. The verdict engine
 * still runs underneath to pick a board, but no verdict word, reason or
 * verdict colour reaches the page. The board shows as a plain tag.
 */
export function HomeView({ conditions: initialConditions }: HomeViewProps) {
  const conditions = useLiveConditions(initialConditions);
  const forecastCaptureFailed = useForecastCapture(initialConditions);
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const { spot } = conditions;
  // No current hour means no board: never carry a tag over from stale data.
  const board = conditions.currentHour === undefined ? undefined : conditions.board;
  let surfHero = <SeaHero board={board} hour={conditions.currentHour} spotName={spot.name} />;
  if (theme.hero === 'eiri') {
    surfHero = (
      <EiriHero
        spotId={spot.id}
        board={board}
        spotName={spot.name}
        hour={conditions.currentHour}
        buoy={conditions.buoy}
        tides={conditions.tides}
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
  const now = conditions.evaluatedAt ?? conditions.loadedAt;
  const fresh = isForecastFresh(conditions.loadedAt, now);
  const notices = surfNotices({
    refreshWarning: undefined,
    forecast: fresh ? conditions.hours : [],
    now,
    firstLight: fresh && headline.kind === 'dark' ? headline.firstLight?.hour : undefined,
  });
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
          spotId={spot.id}
          spotName={spot.name}
          hour={conditions.currentHour}
          latitude={spot.latitude}
          longitude={spot.longitude}
          timezone={spot.timezone}
          night={<DarkHeroCopy {...darkProps} />}
        />
      ) : (
        <DarkHero {...darkProps} />
      );
  }

  if (headline.kind === 'none') {
    hero = (
      <header style={UNAVAILABLE_HEADER}>
        <h1>Current conditions unavailable</h1>
        <p>
          Waves, wind and board for this hour: Unknown. The forecast for this hour did not load.
          Reload to check for updates.
        </p>
      </header>
    );
  }

  return (
    <>
      <SiteHeader spot={spot} />

      <main>
        {notices.length > 0 && (
          <div style={NOTICES}>
            <Warnings warnings={notices} />
          </div>
        )}
        {hero}

        <div style={SECTIONS}>
          <Warnings warnings={conditions.warnings} />
          <DayStrip key={spot.id} conditions={conditions} />
          <p style={{ ...DISCLAIMER, color: tokens.textSoft }}>
            These are regional sea estimates, not measured breaking waves at {spot.name}. This is
            information, not advice: you decide whether to surf.{' '}
            <Link href="/about" style={{ color: tokens.accent }}>
              About this information
            </Link>
          </p>
          <section style={{ ...BEACH_CHECK, border: `1px solid ${tokens.border}` }}>
            <Link
              href={`/log?spot=${encodeURIComponent(spot.id)}`}
              style={{ color: tokens.accent }}
            >
              Been to the beach? Add a quick check
            </Link>
            <p style={{ ...BEACH_CHECK_NOTE, color: tokens.textSubtle }}>
              Save what you saw and whether it was good enough for you. Private on this device. No
              automatic forecast changes.
            </p>
            {forecastCaptureFailed ? (
              <p role="status" style={{ ...BEACH_CHECK_NOTE, color: tokens.textSoft }}>
                This device could not save the forecast comparison. You can still record a beach
                check without a matching forecast.
              </p>
            ) : null}
          </section>
          {conditions.buoy !== undefined || spot.buoyStationId !== undefined ? (
            <BuoyCard buoy={conditions.buoy} spot={spot} />
          ) : null}
          <TideCard tides={conditions.tides} spot={spot} />
          <SunCard at={conditions.loadedAt} spot={spot} />
          <AlertCard spotId={spot.id} spotName={spot.name} />
        </div>
      </main>
    </>
  );
}
