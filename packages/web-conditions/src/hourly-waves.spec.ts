import { createElement } from 'react';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { CREST_PATH, FOAM_PATH, WIND_BADGE_PATH } from '@tonnta/feature-hourly-waves';
import type { HourlyConditions, TideEvent } from '@tonnta/types';
import { ThemeProvider } from '@tonnta/web-shell';

import { HourlyWaves } from './hourly-waves';

const START = Date.parse('2026-07-04T00:00:00Z');
const HOUR_MS = 3_600_000;
const NOW = START + 30 * 60_000;

/** Two days of hours, each with a primary and a secondary swell, so every column draws two waves. */
const hours: HourlyConditions[] = Array.from({ length: 48 }, (_, i) => ({
  time: new Date(START + i * HOUR_MS).toISOString(),
  waveHeightM: 1.2,
  wavePeriodS: 9,
  waveDirectionDeg: 70,
  windSpeedKmh: 12,
  windGustKmh: 18,
  windDirectionDeg: 250,
  windState: 'offshore',
  primarySwell: { heightM: 0.9, periodS: 11, directionDeg: 80 },
  secondarySwell: { heightM: 0.4, periodS: 6, directionDeg: 120 },
}));

const tides: TideEvent[] = Array.from({ length: 12 }, (_, i) => ({
  time: new Date(START - 6 * HOUR_MS + i * 6 * HOUR_MS).toISOString(),
  kind: i % 2 === 0 ? 'high' : 'low',
  heightM: i % 2 === 0 ? 1.7 : -1.6,
}));

function renderStrip(): string {
  return renderToStaticMarkup(
    createElement(ThemeProvider, {
      initialThemeId: 'eiri',
      children: createElement(HourlyWaves, { hours, tides, timezone: 'Europe/Dublin', now: NOW }),
    })
  );
}

function count(html: string, part: string): number {
  return html.split(part).length - 1;
}

describe('hour by hour strip markup', () => {
  const html = renderStrip();
  const columns = count(html, '<div aria-hidden="true"');

  it('draws a column for every forecast hour', () => {
    expect(columns).toBe(hours.length);
    expect(html).toContain('0:00');
    expect(html).toContain('offshore');
  });

  it('writes each repeated shape once and draws it in every column', () => {
    expect(count(html, CREST_PATH)).toBe(1);
    expect(count(html, FOAM_PATH)).toBe(1);
    expect(count(html, WIND_BADGE_PATH)).toBe(1);
    expect(html.match(/<use href="#waves-\w+-crest"/g)).toHaveLength(columns * 2);
    expect(html.match(/<use href="#waves-\w+-badge"/g)).toHaveLength(columns);
    expect(html.match(/<use href="#waves-\w+-arrow"/g)).toHaveLength(columns);
    const shapeIds = html.match(/ id="waves-\w+-(crest|arrow|badge)"/g);
    expect(shapeIds).toHaveLength(3);
  });

  it('keeps a column small: its styles come from the stylesheet, not from each column', () => {
    const strip = html.slice(html.indexOf('data-testid="hourly-waves"'));
    const first = strip.indexOf('<div aria-hidden="true"');
    const second = strip.indexOf('<div aria-hidden="true"', first + 1);
    const third = strip.indexOf('<div aria-hidden="true"', second + 1);
    const column = strip.slice(second, third);
    expect(column).not.toContain('style=');
    expect(column.length).toBeLessThan(1300);
  });
});
