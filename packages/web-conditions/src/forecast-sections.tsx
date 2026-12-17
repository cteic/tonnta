'use client';

import { useId, useState } from 'react';

import {
  dayFactsText,
  selectedSurfDay,
  sunTimes,
  surfDayDetail,
  surfForecastAt,
  UNKNOWN,
  WIND_STATE_LABEL,
} from '@tonnta/data';
import type { BuoyObservation, DayFacts, Spot, TideEvent } from '@tonnta/types';
import type { ThemeTokens } from '@tonnta/web-shell';
import { useAppTheme } from '@tonnta/web-shell';

import type { SpotConditions } from './conditions';
import { ConditionsChart } from './conditions-chart';
import { compassPoint, formatDayDate, formatDayName, formatHour } from './format';
import { HourlyWaves } from './hourly-waves';

function cardStyle(tokens: ThemeTokens): React.CSSProperties {
  return {
    background: tokens.surface,
    border: `${tokens.cardBorderPx ?? 1}px solid ${tokens.border}`,
    borderRadius: tokens.cardRadiusPx ?? 16,
    padding: 20,
  };
}

function eyebrowStyle(tokens: ThemeTokens): React.CSSProperties {
  return {
    margin: 0,
    fontSize: 11,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.14em',
    color: tokens.textSubtle,
  };
}

const MONO: React.CSSProperties = {
  fontFamily: "'Spline Sans Mono', monospace",
};

const NO_TIDES: TideEvent[] = [];

interface DayStripProps {
  conditions: Pick<SpotConditions, 'hours' | 'tideSeries' | 'spot' | 'loadedAt' | 'evaluatedAt'>;
}

export function DayStrip({ conditions }: DayStripProps) {
  const {
    theme: { tokens, hero },
  } = useAppTheme();
  const [selected, setSelected] = useState<string>();
  const panelId = useId();
  const { hours, tideSeries = NO_TIDES, spot, loadedAt, evaluatedAt = loadedAt } = conditions;
  const forecast = surfForecastAt(hours, spot, loadedAt, evaluatedAt);
  if (forecast.status === 'stale' || !forecast.days.some((day) => day.maxWaveHeightM !== undefined))
    return <p>Daily forecast: {UNKNOWN}</p>;
  const coastal = hero === 'eiri';
  const surface = coastal ? '#1A343F' : tokens.surface;
  const wave = coastal ? '#E8ECEB' : tokens.sea.maybe;
  const active = selectedSurfDay(forecast.days, selected);
  const detail =
    active === undefined ? undefined : surfDayDetail(hours, spot, active.date, evaluatedAt);
  const timezone = spot.timezone;
  return (
    <>
      <HourlyWaves hours={hours} tides={tideSeries} timezone={timezone} now={evaluatedAt} />
      <section style={{ containerType: 'inline-size' }}>
        <h2 style={{ ...eyebrowStyle(tokens), color: tokens.textSoft, marginBottom: 8 }}>
          An tseachtain · The week ahead
        </h2>
        <p style={{ margin: '0 0 12px', fontSize: 14, color: tokens.textSoft }}>
          Peak wave estimates · Select a day for daylight hours.
        </p>
        <div className="tonnta-week">
          {forecast.days.map((day) => {
            const date = day.date + 'T12:00:00Z';
            const expanded = active?.date === day.date;
            const name = formatDayName(date, timezone);
            const shortDate = formatDayDate(date, timezone);
            const peak =
              day.maxWaveHeightM === undefined ? UNKNOWN : day.maxWaveHeightM.toFixed(1) + ' m';
            return (
              <button
                type="button"
                key={day.date}
                disabled={day.maxWaveHeightM === undefined}
                aria-expanded={expanded}
                aria-controls={panelId}
                aria-label={name + ' ' + shortDate + ', highest waves ' + peak}
                data-testid={'surf-day-' + day.date}
                onClick={() => setSelected(expanded ? undefined : day.date)}
                style={{
                  ...cardStyle(tokens),
                  minWidth: 0,
                  background: expanded ? tokens.accentSoftBg : surface,
                  padding: '10px 0',
                  borderRadius: coastal ? 6 : (tokens.cardRadiusPx ?? 16),
                  overflow: 'hidden',
                  color: tokens.text,
                  font: 'inherit',
                  cursor: day.maxWaveHeightM === undefined ? 'default' : 'pointer',
                  borderColor: expanded ? tokens.accent : tokens.border,
                  boxShadow: expanded ? 'inset 0 0 0 1px ' + tokens.accent : undefined,
                  opacity: day.maxWaveHeightM === undefined ? 0.65 : 1,
                }}
              >
                <strong style={{ display: 'block', fontSize: 13 }}>{name}</strong>
                <span style={{ display: 'block', fontSize: 12, color: tokens.textSoft }}>
                  {shortDate}
                </span>
                <span className="tonnta-peak">
                  {day.maxWaveHeightM === undefined ? (
                    '—'
                  ) : (
                    <>
                      {day.maxWaveHeightM.toFixed(1)}
                      <small> m</small>
                    </>
                  )}
                </span>
                <svg
                  aria-hidden="true"
                  width="100%"
                  height={32}
                  viewBox="0 50 340 125"
                  preserveAspectRatio="none"
                  style={{ display: 'block' }}
                >
                  {day.bands?.map((band) => (
                    <path
                      key={band.opacity}
                      d={band.path}
                      fill={expanded ? tokens.accent : wave}
                      opacity={band.opacity}
                    />
                  ))}
                </svg>
              </button>
            );
          })}
        </div>
        <div id={panelId} hidden={!detail}>
          {detail && (
            <div
              style={{ ...cardStyle(tokens), marginTop: 10, padding: 16 }}
              data-testid="surf-day-detail"
            >
              <h3 style={{ fontSize: 17, margin: 0 }}>
                {formatDayName(detail.date + 'T12:00:00Z', timezone)}{' '}
                {formatDayDate(detail.date + 'T12:00:00Z', timezone)}
              </h3>
              <p style={{ fontSize: 13, color: tokens.textSoft }}>
                {[
                  detail.sunrise && 'Sunrise ' + formatHour(detail.sunrise, timezone),
                  detail.sunset && 'Sunset ' + formatHour(detail.sunset, timezone),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {detail.range && <DaySummary day={detail.range} />}
              {detail.hours.length === 0 && (
                <p>No forecast for the full daylight hours left on this day.</p>
              )}
              {detail.hours.length > 0 && (
                <table className="tonnta-hourly" style={{ borderColor: tokens.border }}>
                  <caption className="tonnta-visually-hidden">
                    Daylight hours at {spot.name} on {detail.date}
                  </caption>
                  <thead style={{ color: tokens.textSoft }}>
                    <tr>
                      {[
                        ['Time', 'local'],
                        ['Waves', 'm'],
                        ['Period', 's'],
                        ['Wind', 'km/h'],
                        ['Gusts', 'km/h'],
                      ].map(([label, unit]) => (
                        <th key={label} scope="col">
                          {label}
                          <small>{unit}</small>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.hours.map(({ time, reading }) => (
                      <tr key={time}>
                        <th scope="row">
                          <time dateTime={time}>{formatHour(time, timezone)}</time>
                        </th>
                        <td>{reading.waveHeightM.toFixed(1)}</td>
                        <td>{Math.round(reading.wavePeriodS)}</td>
                        <td>
                          {Math.round(reading.windSpeedKmh)}
                          <span style={{ color: tokens.textSoft }}>
                            {WIND_STATE_LABEL[reading.windState]}
                          </span>
                        </td>
                        <td>{Math.round(reading.windGustKmh)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
        <p style={{ margin: '10px 0 0', fontSize: 12, color: tokens.textSoft }}>
          Open-Meteo model estimates for open water, not breaking waves at the beach.
        </p>
      </section>
      <ConditionsChart key={forecast.hours[0]?.time} hours={forecast.hours} timezone={timezone} />
    </>
  );
}

export function DaySummary({ day }: { day: DayFacts }) {
  const {
    theme: { tokens },
  } = useAppTheme();
  const text = dayFactsText(day);
  return (
    <dl className="tonnta-day-summary" style={{ background: tokens.bg, color: tokens.textSoft }}>
      {[
        ['Waves', text.waves],
        ['Period', text.period],
        ['Wind', text.wind],
        ['Gusts to', text.gusts],
      ].map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd style={{ color: tokens.text }}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SunCard({ at, spot }: { at: number; spot: Spot }) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const { sunrise, sunset } = sunTimes(at, spot.latitude, spot.longitude);
  const clock = (value: number | undefined): string =>
    value === undefined ? UNKNOWN : formatHour(new Date(value).toISOString(), spot.timezone);
  return (
    <section style={cardStyle(tokens)}>
      <h2 style={eyebrowStyle(tokens)}>Grian · Sun at {spot.name}</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginTop: 12 }}>
        <Stat label="sunrise" value={clock(sunrise)} />
        <Stat label="sunset" value={clock(sunset)} />
      </div>
    </section>
  );
}

export function TideCard({ tides, spot }: { tides: TideEvent[]; spot: Spot }) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const upcoming = tides.slice(0, 4);
  return (
    <section style={cardStyle(tokens)}>
      <h2 style={eyebrowStyle(tokens)}>Taoidí · Tides at {spot.tideStationId ?? spot.name}</h2>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(240px,100%),1fr))',
          gap: 10,
          marginTop: 12,
        }}
      >
        {upcoming.map((tide) => (
          <div
            key={tide.time}
            style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}
          >
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: tide.kind === 'high' ? tokens.positive : tokens.textSubtle,
                width: 36,
              }}
            >
              {tide.kind}
            </span>
            <span style={{ ...MONO, fontSize: 15, color: tokens.text }}>
              {formatDayName(tide.time, spot.timezone)} {formatHour(tide.time, spot.timezone)}
            </span>
            <span style={{ ...MONO, fontSize: 12, color: tokens.textSoft }}>
              {tide.heightM.toFixed(1)}m OD Malin
            </span>
          </div>
        ))}
        {upcoming.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: tokens.textSubtle }}>Tide times: {UNKNOWN}</p>
        ) : null}
      </div>
      {upcoming.length > 0 ? (
        <p style={{ ...MONO, margin: '12px 0 0', fontSize: 11, color: tokens.textSubtle }}>
          heights in metres relative to OD Malin · Marine Institute
        </p>
      ) : null}
    </section>
  );
}

export function BuoyCard({ buoy, spot }: { buoy?: BuoyObservation | undefined; spot: Spot }) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const stationId = buoy?.stationId ?? spot.buoyStationId ?? 'buoy';
  const windDirection =
    buoy?.windDirectionDeg === undefined ? '' : ` ${compassPoint(buoy.windDirectionDeg)}`;
  return (
    <section style={cardStyle(tokens)}>
      <h2 style={eyebrowStyle(tokens)}>
        {buoy !== undefined ? (
          <span
            data-tonnta-animated
            style={{
              display: 'inline-block',
              width: 7,
              height: 7,
              borderRadius: 999,
              background: tokens.positive,
              marginRight: 8,
              animation: 'tonntaPulse 1.6s ease-in-out infinite',
            }}
          />
        ) : null}
        Anois ar an mbaoi · Now at {stationId}
      </h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginTop: 12 }}>
        <Stat
          label="waves"
          value={buoy?.waveHeightM === undefined ? UNKNOWN : `${buoy.waveHeightM.toFixed(2)}m`}
        />
        <Stat
          label="period"
          value={buoy?.wavePeriodS === undefined ? UNKNOWN : `${buoy.wavePeriodS.toFixed(1)}s`}
        />
        <Stat
          label="wind"
          value={
            buoy?.windSpeedKmh === undefined
              ? UNKNOWN
              : `${Math.round(buoy.windSpeedKmh)}km/h${windDirection}`
          }
        />
        <Stat
          label="sea temp"
          value={buoy?.seaTempC === undefined ? UNKNOWN : `${buoy.seaTempC.toFixed(1)}°C`}
        />
      </div>
      <p style={{ ...MONO, margin: '14px 0 0', fontSize: 11, color: tokens.textSubtle }}>
        {buoy !== undefined
          ? `reported ${formatDayName(buoy.time, spot.timezone)} ${formatHour(buoy.time, spot.timezone)} · `
          : 'no report loaded · '}
        Marine Institute · offshore measurement, not beach surf
      </p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  return (
    <div>
      <p style={{ ...MONO, margin: 0, fontSize: 20, fontWeight: 500, color: tokens.text }}>
        {value}
      </p>
      <p style={{ margin: 0, fontSize: 11, color: tokens.textSubtle }}>{label}</p>
    </div>
  );
}

export function Warnings({ warnings }: { warnings: string[] }) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  if (warnings.length === 0) return null;
  return (
    <div
      role="status"
      style={{
        ...cardStyle(tokens),
        borderColor: tokens.dangerBorder,
        padding: '12px 16px',
      }}
    >
      {warnings.map((warning) => (
        <p key={warning} style={{ margin: 0, fontSize: 13, color: tokens.textMuted }}>
          {warning}
        </p>
      ))}
    </div>
  );
}
