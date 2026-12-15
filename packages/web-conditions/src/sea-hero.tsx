'use client';

import {
  boardTag,
  driftingBands,
  SEA_BAND_HEIGHT,
  SEA_CREST,
  surfFactsLine,
  surfHourFacts,
} from '@tonnta/data';
import type { Board, HourlyConditions } from '@tonnta/types';
import { useAppTheme } from '@tonnta/web-shell';

import { SeaStateLabel } from './sea-state-label';

/**
 * The living sea — Tonnta's signature. Three drifting sine bands whose
 * amplitude, wavelength, speed and colour are computed from the real
 * conditions: glassy days barely move, clean swell rolls in ordered bands,
 * onshore mess is short and jittery. The sea IS the data visualisation.
 */

interface SeaHeroProps {
  hour?: HourlyConditions | undefined;
  /** The board the engine picked for this hour, shown as a plain tag. */
  board?: Board | undefined;
  spotName: string;
}

const VERDICT_SEA: Record<string, string> = {
  go: '#5E9A8C',
  maybe: '#557D86',
  flat: '#9FB8B3',
  blown: '#4A5A61',
  unrated: '#557D86',
};

export function SeaBands({
  hour,
  verdict,
  colour,
}: {
  hour: HourlyConditions | undefined;
  verdict?: string | undefined;
  /** Explicit band colour (themes override the default verdict mapping). */
  colour?: string | undefined;
}) {
  const resolved =
    colour ?? (verdict === undefined ? undefined : VERDICT_SEA[verdict]) ?? '#557D86';
  const bands = driftingBands(hour);

  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {bands.map((band, index) => (
        <div
          key={index}
          className="tonnta-sea-band"
          data-tonnta-animated
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: SEA_BAND_HEIGHT,
            animation: `tonntaDrift ${band.durationS}s linear infinite`,
            width: band.travel * 2,
          }}
        >
          <svg
            width={band.travel * 2}
            height={SEA_BAND_HEIGHT}
            viewBox={`0 0 ${band.travel * 2} ${SEA_BAND_HEIGHT}`}
            preserveAspectRatio="none"
            style={{ display: 'block', height: '100%', width: '100%' }}
          >
            <path d={band.path} fill={resolved} opacity={band.opacity} />
            {band.crestOpacity > 0 ? (
              <path d={band.crest} fill={SEA_CREST.colour} opacity={band.crestOpacity} />
            ) : null}
          </svg>
        </div>
      ))}
    </div>
  );
}

export function SeaHero({ hour, board, spotName }: SeaHeroProps) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const facts = surfHourFacts(hour);
  const tag = boardTag(board);

  return (
    <header
      style={{
        position: 'relative',
        background: tokens.heroGradient,
        overflow: 'hidden',
        paddingBottom: 150,
      }}
    >
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          maxWidth: 720,
          margin: '0 auto',
          padding: '12px 24px 0',
        }}
      >
        <div className="tonnta-surface-in">
          <p
            style={{
              margin: 0,
              fontFamily: "'General Sans', sans-serif",
              fontSize: 13,
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.14em',
              color: tokens.textSoft,
            }}
          >
            Tonnta · Waves now
          </p>
          <h1
            style={{
              margin: '2px 0 10px',
              fontFamily: "'Clash Display', sans-serif",
              fontWeight: 700,
              fontSize: 'clamp(56px, 14vw, 96px)',
              lineHeight: 0.98,
              letterSpacing: '-0.02em',
              color: tokens.text,
            }}
          >
            <span className="tonnta-visually-hidden">{spotName} surf conditions: waves </span>
            {facts.waveHeight}
          </h1>
          <SeaStateLabel
            hour={hour}
            wordStyle={{
              margin: '0 0 10px',
              fontFamily: "'Clash Display', sans-serif",
              fontWeight: 600,
              fontSize: 'clamp(24px, 6vw, 32px)',
              lineHeight: 1.1,
              color: tokens.text,
            }}
            ruleStyle={{
              marginTop: 2,
              fontFamily: "'Spline Sans Mono', monospace",
              fontWeight: 400,
              fontSize: 12,
              letterSpacing: '0.04em',
              color: tokens.textMuted,
            }}
          />
          <p
            style={{
              margin: 0,
              maxWidth: 440,
              fontFamily: "'Spline Sans Mono', monospace",
              fontSize: 14,
              lineHeight: 1.6,
              color: tokens.textMuted,
            }}
          >
            {surfFactsLine(facts)}
          </p>

          {tag !== undefined ? (
            <p style={{ margin: '22px 0 0', fontSize: 13, color: tokens.textSoft }}>
              Board{' '}
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  marginLeft: 6,
                  padding: '6px 14px',
                  borderRadius: 999,
                  border: `1px solid ${tokens.border}`,
                  background: tokens.surface,
                  color: tokens.text,
                  fontFamily: "'Clash Display', sans-serif",
                  fontWeight: 600,
                  fontSize: 15,
                }}
              >
                {tag}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      <SeaBands hour={hour} colour={tokens.sea.maybe} />
    </header>
  );
}
