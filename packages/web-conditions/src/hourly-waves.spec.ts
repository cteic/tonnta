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

function renderStrip(forecast: HourlyConditions[] = hours, readAt?: number): string {
  return renderToStaticMarkup(
    createElement(ThemeProvider, {
      initialThemeId: 'eiri',
      children: createElement(HourlyWaves, {
        hours: forecast,
        tides,
        timezone: 'Europe/Dublin',
        now: NOW,
        readAt,
      }),
    })
  );
}

/** What a reader sees: no tags or comments, and single spaces. */
function visibleText(html: string): string {
  return html
    .replace(/<!--[^]*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
}

/** The same hours with the sea parts replaced, so a test names exactly what the source sent. */
function withParts(
  parts: Pick<HourlyConditions, 'primarySwell' | 'secondarySwell' | 'windWaves'>
): HourlyConditions[] {
  return hours.map((hour) => {
    const combined: HourlyConditions = { ...hour };
    delete combined.primarySwell;
    delete combined.secondarySwell;
    return { ...combined, ...parts };
  });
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

describe('the selected hour names the combined sea, each part and when the forecast was read', () => {
  const READ_AT = Date.parse('2026-07-04T00:25:00Z');

  it('writes the combined sea, both swells and the wind waves into the server markup', () => {
    const text = visibleText(
      renderStrip(
        withParts({
          primarySwell: { heightM: 0.9, periodS: 11, directionDeg: 80 },
          secondarySwell: { heightM: 0.4, periodS: 6, directionDeg: 120 },
          windWaves: { heightM: 0.5, periodS: 3.1, directionDeg: 190 },
        }),
        READ_AT
      )
    );
    expect(text).toContain(
      'Combined sea 1.2 m · 9 s · from ENE Primary 0.9 m · 11 s · from E Secondary 0.4 m · 6 s · from ESE Wind waves 0.5 m · 3 s · from S Model estimates read 1:25'
    );
  });

  it('shows only the values the source sent and says which part is not available', () => {
    const text = visibleText(
      renderStrip(withParts({ primarySwell: { heightM: 0.8, directionDeg: 234 } }), READ_AT)
    );
    expect(text).toContain('Primary 0.8 m · from SW ');
    expect(text).toContain('Secondary Not available');
    expect(text).toContain('Wind waves Not available');
    expect(text).not.toContain('Wind waves 0');
  });

  it('says the parts are not available when the source sent only the combined sea', () => {
    const text = visibleText(renderStrip(withParts({}), READ_AT));
    expect(text).toContain(
      'Combined sea 1.2 m · 9 s · from ENE Swell and wind waves: not available Model estimates read 1:25'
    );
    expect(text).not.toContain('Primary');
    expect(text).not.toContain('Wind waves 0');
  });

  it('says the read time is not available when the source gave none', () => {
    const text = visibleText(renderStrip());
    expect(text).toContain('Model estimates read: time not available');
  });

  it('writes the lines once, above the strip, and adds nothing to a column', () => {
    const html = renderStrip(
      withParts({ windWaves: { heightM: 0.5, periodS: 3.1, directionDeg: 190 } }),
      READ_AT
    );
    expect(count(html, 'Wind waves')).toBe(1);
    expect(count(html, 'Model estimates read')).toBe(1);
    expect(html.indexOf('Model estimates read')).toBeLessThan(
      html.indexOf('data-testid="hourly-waves"')
    );
  });

  it('gives facts only: no verdict or advice words', () => {
    const lines = renderStrip(withParts({ windWaves: { heightM: 0.5 } }), READ_AT);
    const start = lines.indexOf('data-testid="sea-components"');
    const text = visibleText(lines.slice(start, lines.indexOf('</p>', start)));
    expect(text).not.toMatch(/\b(go|good|great|clean|messy|poor|best|worth|should|avoid)\b/i);
  });
});
