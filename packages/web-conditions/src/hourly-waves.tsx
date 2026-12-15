'use client';

import { useRef } from 'react';

import {
  CREST_PATH,
  crestsFor,
  ENERGY_NOTE,
  FOAM_PATH,
  hourColumnWords,
  hourHeadline,
  hourSpokenLabel,
  steppedIndex,
  swellText,
  useHourlyWaves,
  waveColours,
} from '@tonnta/feature-hourly-waves';
import type { HourlyConditions } from '@tonnta/types';
import { useAppTheme } from '@tonnta/web-shell';

const COLUMN = 52;
const CRESTS = { width: COLUMN, height: 72 };

interface HourlyWavesProps {
  hours: HourlyConditions[];
  timezone: string;
  now: number;
}

/** Every forecast hour as waves drawn to height, with its energy and wind underneath. */
export function HourlyWaves({ hours: forecast, timezone, now }: HourlyWavesProps) {
  const {
    theme: { tokens, hero },
  } = useAppTheme();
  const colours = waveColours(hero === 'cairt' || hero === 'postaer');
  const strip = useRef<HTMLDivElement>(null);
  const { hours, scaleM, selected, selectedIndex, select } = useHourlyWaves(
    forecast,
    timezone,
    now
  );
  if (selected === undefined) return null;
  const { conditions } = selected;

  function choose(index: number) {
    select(index);
    const el = strip.current;
    if (el === null) return;
    const left = index * COLUMN;
    if (left < el.scrollLeft) el.scrollLeft = left;
    if (left + COLUMN > el.scrollLeft + el.clientWidth) {
      el.scrollLeft = left + COLUMN - el.clientWidth;
    }
  }

  return (
    <section
      style={{
        minWidth: 0,
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
        borderRadius: tokens.cardRadiusPx ?? 16,
        padding: '16px 0',
      }}
    >
      <div style={{ padding: '0 16px' }}>
        <h2 style={{ fontSize: 16, margin: 0 }}>Hour by hour</h2>
        <p aria-live="polite" style={{ margin: '6px 0 0', fontSize: 13, color: tokens.textSoft }}>
          {hourHeadline(selected, timezone)}
        </p>
        {conditions?.primarySwell === undefined &&
        conditions?.secondarySwell === undefined ? null : (
          <p style={{ margin: '4px 0 0', fontSize: 13 }}>
            <span style={{ color: colours.primary }}>
              Primary {swellText(conditions.primarySwell)}
            </span>
            <br />
            <span style={{ color: colours.secondary }}>
              Secondary {swellText(conditions.secondarySwell)}
            </span>
          </p>
        )}
      </div>
      <div
        ref={strip}
        role="slider"
        tabIndex={0}
        aria-label="Hourly waves, energy and wind"
        aria-valuemin={0}
        aria-valuemax={hours.length - 1}
        aria-valuenow={selectedIndex}
        aria-valuetext={hourSpokenLabel(selected, timezone)}
        data-testid="hourly-waves"
        style={{
          display: 'flex',
          overflowX: 'auto',
          overscrollBehaviorX: 'contain',
          margin: '12px 0 0',
        }}
        onKeyDown={(event) => {
          const steps = new Map([
            ['ArrowLeft', -1],
            ['ArrowDown', -1],
            ['ArrowRight', 1],
            ['ArrowUp', 1],
            ['PageDown', -24],
            ['PageUp', 24],
            ['Home', -hours.length],
            ['End', hours.length],
          ]);
          const step = steps.get(event.key);
          if (step === undefined) return;
          event.preventDefault();
          choose(steppedIndex(hours.length, selectedIndex, step));
        }}
      >
        {hours.map((hour, index) => {
          const words = hourColumnWords(hour, timezone);
          return (
            <div
              key={hour.time}
              aria-hidden="true"
              onClick={() => choose(index)}
              style={{
                flex: `0 0 ${COLUMN}px`,
                boxSizing: 'border-box',
                minWidth: 0,
                textAlign: 'center',
                fontSize: 12,
                lineHeight: '20px',
                cursor: 'pointer',
                borderLeft: `1px solid ${hour.dayLabel === undefined ? 'transparent' : tokens.border}`,
                background: index === selectedIndex ? tokens.accentSoftBg : undefined,
              }}
            >
              <div style={{ height: 20, whiteSpace: 'nowrap', fontWeight: 600 }}>
                {hour.dayLabel}
              </div>
              <div style={{ color: tokens.textSoft }}>{words.clock}</div>
              <svg
                width={CRESTS.width}
                height={CRESTS.height}
                viewBox={`0 0 ${CRESTS.width} ${CRESTS.height}`}
                style={{ display: 'block' }}
              >
                {crestsFor(hour.conditions, scaleM, CRESTS).map((crest) => (
                  <g
                    key={crest.tone}
                    transform={`translate(${crest.x} ${crest.y}) scale(${crest.width} ${crest.height})`}
                  >
                    <path d={CREST_PATH} fill={colours[crest.tone]} opacity={0.85} />
                    <path d={FOAM_PATH} fill={colours.foam} />
                  </g>
                ))}
              </svg>
              <div style={{ fontWeight: 600 }}>{words.height}</div>
              <div style={{ color: colours.energy, fontWeight: 600 }}>{words.energy}</div>
              <div style={{ color: tokens.textSoft }}>
                {words.windArrowDeg === undefined ? null : (
                  <svg width="11" height="11" viewBox="0 0 16 16" style={{ marginRight: 3 }}>
                    <path
                      d="M8 1 13 14 8 11 3 14Z"
                      fill="currentColor"
                      transform={`rotate(${words.windArrowDeg} 8 8)`}
                    />
                  </svg>
                )}
                {words.wind}
              </div>
            </div>
          );
        })}
      </div>
      <p style={{ margin: '10px 16px 0', fontSize: 12, color: tokens.textSoft }}>
        Waves m · <span style={{ color: colours.energy }}>energy kJ</span> · wind km/h.{' '}
        {ENERGY_NOTE}
      </p>
    </section>
  );
}
