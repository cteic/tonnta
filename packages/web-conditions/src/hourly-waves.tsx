'use client';

import type { CSSProperties } from 'react';
import { useId, useRef } from 'react';

import {
  CREST_PATH,
  crestsFor,
  ENERGY_NOTE,
  FOAM_PATH,
  hourColumnWords,
  hourHeadline,
  hourSpokenLabel,
  seaComponentLines,
  seaFreshnessLine,
  steppedIndex,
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

import { thousandths } from './format';

const COLUMN = 52;
const CRESTS = { width: COLUMN, height: 72 };
const TIDE = { width: COLUMN, height: 44 };
const HOUR_MS = 3_600_000;

interface HourlyWavesProps {
  hours: HourlyConditions[];
  tides: TideEvent[];
  timezone: string;
  now: number;
  /** When the forecast was read from its source. Undefined when the source gave no time. */
  readAt: number | undefined;
}

interface TurnedArrowProps {
  degrees: number;
  shape: string;
}

function TurnedArrow({ degrees, shape }: TurnedArrowProps) {
  return (
    <svg className="arrow" width="11" height="11" viewBox="0 0 16 16">
      <use href={shape} transform={`rotate(${degrees} 8 8)`} />
    </svg>
  );
}

/** Every forecast hour as waves drawn to height, with their direction, energy, wind and tide. */
export function HourlyWaves({ hours: forecast, tides, timezone, now, readAt }: HourlyWavesProps) {
  const {
    theme: { tokens, hero },
  } = useAppTheme();
  const colours = waveColours(hero === 'cairt' || hero === 'postaer');
  const strip = useRef<HTMLDivElement>(null);
  // Each repeated shape is written once and drawn in every column with <use>.
  // useId can contain characters a url(#id) reference cannot.
  const shapeId = `waves-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const crestShape = `#${shapeId}-crest`;
  const arrowShape = `#${shapeId}-arrow`;
  const badgeShape = `#${shapeId}-badge`;
  const { hours, scaleM, selected, selectedIndex, select, tide } = useHourlyWaves(
    forecast,
    tides,
    timezone,
    now
  );
  if (selected === undefined) return null;
  const seaLines = seaComponentLines(selected.conditions);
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

  const stripStyle: CSSProperties & Record<`--waves-${string}`, string> = {
    '--waves-soft': tokens.textSoft,
    '--waves-energy': colours.energy,
    '--waves-tide': colours.tide,
    '--waves-wind-text': colours.windText,
    display: 'flex',
    overflowX: 'auto',
    overscrollBehaviorX: 'contain',
    margin: '12px 0 0',
  };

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
        {seaLines.length === 0 ? null : (
          <p data-testid="sea-components" style={{ margin: '4px 0 0', fontSize: 13 }}>
            {seaLines.map((line) => (
              <span key={line.text} style={{ display: 'block', color: colours[line.part] }}>
                {line.text}
              </span>
            ))}
            <span
              data-testid="sea-freshness"
              style={{ display: 'block', fontSize: 12, color: tokens.textSoft }}
            >
              {seaFreshnessLine(readAt, timezone)}
            </span>
          </p>
        )}
        {selectedTide === undefined ? null : (
          <p style={{ margin: '4px 0 0', fontSize: 13, color: colours.tide }}>{selectedTide}</p>
        )}
      </div>
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <defs>
          <g id={crestShape.slice(1)}>
            <path d={CREST_PATH} opacity={0.85} />
            <path d={FOAM_PATH} fill={colours.foam} />
          </g>
          <path id={arrowShape.slice(1)} d="M8 1 13 14 8 11 3 14Z" fill="currentColor" />
          <path id={badgeShape.slice(1)} d={WIND_BADGE_PATH} fill={colours.wind} />
        </defs>
      </svg>
      <div
        ref={strip}
        className="tonnta-waves"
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
        style={stripStyle}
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
                borderLeftColor: hour.dayLabel === undefined ? undefined : tokens.border,
                background: index === selectedIndex ? tokens.accentSoftBg : undefined,
              }}
            >
              <div className="day">{hour.dayLabel}</div>
              <div className="soft">{words.clock}</div>
              <svg
                width={CRESTS.width}
                height={CRESTS.height}
                viewBox={`0 0 ${CRESTS.width} ${CRESTS.height}`}
              >
                {crestsFor(hour.conditions, scaleM, CRESTS).map((crest) => (
                  <use
                    key={crest.tone}
                    href={crestShape}
                    fill={colours[crest.tone]}
                    transform={`translate(${thousandths(crest.x)} ${thousandths(crest.y)}) scale(${thousandths(crest.width)} ${thousandths(crest.height)})`}
                  />
                ))}
              </svg>
              <div className="strong">{words.height}</div>
              <div>
                {words.waveArrowDeg === undefined ? null : (
                  <TurnedArrow degrees={words.waveArrowDeg} shape={arrowShape} />
                )}
                {words.waveFrom}
              </div>
              <div className="energy">{words.energy}</div>
              <svg
                className="wind"
                width="38"
                height="38"
                viewBox={`0 0 ${WIND_BADGE_SIZE} ${WIND_BADGE_SIZE}`}
              >
                {words.windArrowDeg === undefined ? null : (
                  <use href={badgeShape} transform={`rotate(${words.windArrowDeg} 20 20)`} />
                )}
                <text
                  x="20"
                  y="24.5"
                  style={words.windArrowDeg === undefined ? { fill: tokens.textSoft } : undefined}
                >
                  {words.wind}
                </text>
              </svg>
              <div>{words.windFrom}</div>
              <div className="state">{words.windState}</div>
              {tideColumn === undefined ? null : (
                <div className="tide">
                  <svg
                    width={TIDE.width}
                    height={TIDE.height}
                    viewBox={`0 0 ${TIDE.width} ${TIDE.height}`}
                  >
                    <path d={tideColumn.area} />
                    <path d={tideColumn.line} />
                    {tideColumn.marks.map(({ x, y, mark: { time } }) => (
                      <circle key={time} cx={x} cy={y} r="3.5" />
                    ))}
                    {index === 0 && now >= hour.timeMs ? (
                      <path
                        d={`M${((now - hour.timeMs) / HOUR_MS) * TIDE.width} 0V${TIDE.height}`}
                        stroke={tokens.text}
                      />
                    ) : null}
                  </svg>
                  <div className="strong">{markWords?.clock}</div>
                  <div>{markWords?.height}</div>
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
