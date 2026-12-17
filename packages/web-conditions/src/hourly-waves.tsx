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
  TIDE_NOTE,
  tideColumnFor,
  tideMarkWords,
  tideText,
  useHourlyWaves,
  waveColours,
  WIND_BADGE_PATH,
  WIND_BADGE_SIZE,
} from '@tonnta/feature-hourly-waves';
import type { HourlyConditions, TideEvent } from '@tonnta/types';
import { useAppTheme } from '@tonnta/web-shell';

const COLUMN = 52;
const CRESTS = { width: COLUMN, height: 72 };
const TIDE = { width: COLUMN, height: 44 };
const HOUR_MS = 3_600_000;

interface HourlyWavesProps {
  hours: HourlyConditions[];
  tides: TideEvent[];
  timezone: string;
  now: number;
}

interface TurnedArrowProps {
  degrees: number;
}

function TurnedArrow({ degrees }: TurnedArrowProps) {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" style={{ marginRight: 3 }}>
      <path d="M8 1 13 14 8 11 3 14Z" fill="currentColor" transform={`rotate(${degrees} 8 8)`} />
    </svg>
  );
}

/** Every forecast hour as waves drawn to height, with their direction, energy, wind and tide. */
export function HourlyWaves({ hours: forecast, tides, timezone, now }: HourlyWavesProps) {
  const {
    theme: { tokens, hero },
  } = useAppTheme();
  const colours = waveColours(hero === 'cairt' || hero === 'postaer');
  const strip = useRef<HTMLDivElement>(null);
  const { hours, scaleM, selected, selectedIndex, select, tide } = useHourlyWaves(
    forecast,
    tides,
    timezone,
    now
  );
  if (selected === undefined) return null;
  const { conditions } = selected;
  const selectedTide = tideText(tide, Math.max(selected.timeMs, now));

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
        {selectedTide === undefined ? null : (
          <p style={{ margin: '4px 0 0', fontSize: 13, color: colours.tide }}>{selectedTide}</p>
        )}
      </div>
      <div
        ref={strip}
        role="slider"
        tabIndex={0}
        aria-label="Hourly waves, energy, wind and tide"
        aria-valuemin={0}
        aria-valuemax={hours.length - 1}
        aria-valuenow={selectedIndex}
        aria-valuetext={[hourSpokenLabel(selected, timezone), selectedTide]
          .filter(Boolean)
          .join(' ')}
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
          const tideColumn =
            tide === undefined ? undefined : tideColumnFor(tide, hour.timeMs, TIDE);
          const mark = tideColumn?.marks[0]?.mark;
          const markWords = mark === undefined ? undefined : tideMarkWords(mark, timezone);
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
              <div>
                {words.waveArrowDeg === undefined ? null : (
                  <TurnedArrow degrees={words.waveArrowDeg} />
                )}
                {words.waveFrom}
              </div>
              <div style={{ color: colours.energy, fontWeight: 600 }}>{words.energy}</div>
              <svg
                width="38"
                height="38"
                viewBox={`0 0 ${WIND_BADGE_SIZE} ${WIND_BADGE_SIZE}`}
                style={{ display: 'block', margin: '4px auto 0' }}
              >
                {words.windArrowDeg === undefined ? null : (
                  <path
                    d={WIND_BADGE_PATH}
                    fill={colours.wind}
                    transform={`rotate(${words.windArrowDeg} 20 20)`}
                  />
                )}
                <text
                  x="20"
                  y="24.5"
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="700"
                  fill={words.windArrowDeg === undefined ? tokens.textSoft : colours.windText}
                >
                  {words.wind}
                </text>
              </svg>
              <div>{words.windFrom}</div>
              <div
                style={{ height: 20, fontSize: 11, whiteSpace: 'nowrap', color: tokens.textSoft }}
              >
                {words.windState}
              </div>
              {tideColumn === undefined ? null : (
                <div style={{ color: colours.tide, whiteSpace: 'nowrap' }}>
                  <svg
                    width={TIDE.width}
                    height={TIDE.height}
                    viewBox={`0 0 ${TIDE.width} ${TIDE.height}`}
                    style={{ display: 'block', marginTop: 6 }}
                  >
                    <path d={tideColumn.area} fill={colours.tide} opacity={0.2} />
                    <path d={tideColumn.line} fill="none" stroke={colours.tide} strokeWidth="2" />
                    {tideColumn.marks.map(({ x, y, mark: { time } }) => (
                      <circle key={time} cx={x} cy={y} r="3.5" fill={colours.tide} />
                    ))}
                    {index === 0 && now >= hour.timeMs ? (
                      <path
                        d={`M${((now - hour.timeMs) / HOUR_MS) * TIDE.width} 0V${TIDE.height}`}
                        stroke={tokens.text}
                      />
                    ) : null}
                  </svg>
                  <div style={{ height: 20, fontWeight: 600 }}>{markWords?.clock}</div>
                  <div style={{ height: 20 }}>{markWords?.height}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p style={{ margin: '10px 16px 0', fontSize: 12, color: tokens.textSoft }}>
        Waves m, then where they come from ·{' '}
        <span style={{ color: colours.energy }}>energy kJ</span> · wind km/h. {ENERGY_NOTE}
        {tide === undefined ? null : ` ${TIDE_NOTE}`}
      </p>
    </section>
  );
}
