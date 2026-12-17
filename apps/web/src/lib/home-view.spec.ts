import type { AnchorHTMLAttributes } from 'react';
import { createElement } from 'react';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import {
  assessHour,
  coastArt,
  FIRST_LIGHT_THUNDERSTORM_NOTICE,
  getSpot,
  headlineFor,
  MAX_FORECAST_AGE_MS,
  summarizeDayFacts,
  THUNDERSTORM_NOTICE,
} from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';
import type { SpotConditions } from '@tonnta/web-conditions';
import { ThemeProvider } from '@tonnta/web-shell';
import type { ThemeId } from '@tonnta/web-shell';

import { AppFooter } from '@/components/app-footer';
import { HomeView } from '@/components/home-view';

vi.mock('next/link', () => ({
  default: ({
    prefetch,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) =>
    createElement('a', { ...props, 'data-router': 'next', 'data-prefetch': prefetch }),
}));
vi.mock('@tonnta/web-shell', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ThemePicker: () => null,
}));
vi.mock('@/components/spot-switcher', () => ({ SpotSwitcher: () => 'spot-picker' }));
// The alert card needs browser push APIs, so the home view test only checks it is offered.
vi.mock('@/components/alert-card', () => ({
  AlertCard: ({ spotName }: { spotName: string }) => `surf-alerts:${spotName}`,
}));

const donabate = getSpot('donabate');
if (donabate === undefined) throw new Error('Donabate missing');
const spot = donabate;

/** Midday on a summer Saturday at Donabate: daylight, so the headline is the live hour. */
const NOW = Date.parse('2026-07-04T12:30:00Z');
const START = Date.parse('2026-07-04T00:00:00Z');

/** Clean, calm, GO-worthy sea: 0.8m at 9s with a light offshore westerly. */
const hours: HourlyConditions[] = Array.from({ length: 48 }, (_, i) => ({
  time: new Date(START + i * 3_600_000).toISOString(),
  waveHeightM: 0.8,
  wavePeriodS: 9,
  waveDirectionDeg: 70,
  windSpeedKmh: 12,
  windGustKmh: 18,
  windDirectionDeg: 250,
  windState: 'offshore',
  seaTempC: 15.2,
}));

function goConditions(): SpotConditions {
  const currentHour = hours[12];
  if (currentHour === undefined) throw new Error('Missing current hour');
  return {
    spot,
    loadedAt: NOW,
    forecastStatus: 'current',
    board: 'longboard',
    headline: headlineFor(hours, spot, NOW),
    currentHour,
    dayFacts: summarizeDayFacts(hours, spot),
    hours,
    tides: [{ time: '2026-07-04T15:00:00Z', kind: 'high', heightM: 1.9 }],
    swimNow: { verdict: 'ok', reason: 'Calm', nearHighTide: false },
    swimWindows: [],
    warnings: [],
  };
}

function render(element: ReturnType<typeof createElement>, themeId: ThemeId = 'dawn-v1'): string {
  return renderToStaticMarkup(
    createElement(ThemeProvider, { initialThemeId: themeId, children: element })
  );
}

function luminance(hex: string): number {
  const linear = (start: number) => {
    const share = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

function contrast(a: string, b: string): number {
  const light = Math.max(luminance(a), luminance(b));
  const dark = Math.min(luminance(a), luminance(b));
  return (light + 0.05) / (dark + 0.05);
}

/** What a reader sees: no tags, attributes, class names or inline CSS. */
function visibleText(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

const THEME_IDS: readonly ThemeId[] = ['eiri', 'cairt', 'postaer', 'dawn-v1'];

const VERDICT_WORDS = /\b(go|grand|great|maybe|flat|worth it|blown out|téigh)\b/i;

describe('Surf site screen', () => {
  it('starts from a GO-worthy hour, so the facts-only checks below mean something', () => {
    const conditions = goConditions();
    const currentHour = conditions.currentHour;
    if (currentHour === undefined) throw new Error('Missing current hour');
    expect(assessHour(currentHour, spot)).toMatchObject({ verdict: 'go', board: 'longboard' });
    expect(conditions.headline.kind).toBe('hour');
  });

  for (const themeId of THEME_IDS) {
    it(`shows facts and a board tag with no verdict under the ${themeId} theme`, () => {
      const text = visibleText(
        render(createElement(HomeView, { conditions: goConditions() }), themeId)
      );
      expect(text).not.toMatch(VERDICT_WORDS);
      expect(text).not.toMatch(/next good window/i);
      expect(text).toContain('0.8m');
      expect(text).toContain('12km/h');
      expect(text).toContain('WSW');
      expect(text).toMatch(/offshore/);
      expect(text).toMatch(/Board:?\s+Longboard/i);
      expect(text).not.toMatch(/Longboard day/i);
    });
  }

  it('shows a storm covering the live clock above the hero and keeps source warnings', () => {
    const conditions = goConditions();
    conditions.evaluatedAt = NOW + 35 * 60_000;
    conditions.hours = hours.map((hour, i) => (i === 13 ? { ...hour, weatherCode: 95 } : hour));
    conditions.warnings = ['Tide times are unavailable right now.'];
    const html = render(createElement(HomeView, { conditions }), 'eiri');
    expect(html).toContain(THUNDERSTORM_NOTICE);
    expect(html.indexOf(THUNDERSTORM_NOTICE)).toBeLessThan(html.indexOf('data-testid="eiri-hero"'));
    expect(html).toContain('Tide times are unavailable right now.');
    expect(html).not.toContain(FIRST_LIGHT_THUNDERSTORM_NOTICE);
  });

  it('paints the current night forecast independently of first light', () => {
    const night = Date.parse('2026-07-04T01:30:00Z');
    const forecast = hours.map((hour, i) => ({ ...hour, weatherCode: i === 1 ? 61 : 3 }));
    const currentHour = forecast[1];
    if (!currentHour) throw new Error('Missing fixture');
    const conditions = {
      ...goConditions(),
      currentHour,
      loadedAt: night,
      hours: forecast,
      headline: headlineFor(forecast, spot, night),
    };
    const html = render(createElement(HomeView, { conditions }), 'eiri');
    expect(html).toContain('Forecast · Light rain');
    expect(html).toContain('data-sky="rain"');
    expect(html).toContain('coast-buoy');
    expect(html).toContain('data-landmark="Donabate Martello tower"');
    expect(html).toContain('href="/map"');
    const seal = html.match(/<g[^>]*class="coast-seal"[^>]*>(.*?)<\/g>/)?.[1] ?? '';
    for (const { d } of coastArt('seal', true)) expect(seal).toContain(`d="${d}"`);
    expect(html).toContain('coast-porpoise');
    expect(html).not.toContain('Forecast · Overcast');
  });
  it('shows a first-light storm separately from the current hour after dark', () => {
    const night = Date.parse('2026-07-04T01:30:00Z');
    const forecast = hours.map((hour, i) => (i > 1 ? { ...hour, weatherCode: 96 } : hour));
    const conditions = {
      ...goConditions(),
      loadedAt: night,
      hours: forecast,
      headline: headlineFor(forecast, spot, night),
    };
    const text = visibleText(render(createElement(HomeView, { conditions })));
    expect(text).toContain(FIRST_LIGHT_THUNDERSTORM_NOTICE);
    expect(text).not.toContain(THUNDERSTORM_NOTICE);
  });

  it('suppresses current and first-light storm notices when the forecast expires', () => {
    const night = Date.parse('2026-07-04T01:30:00Z');
    const forecast = hours.map((hour) => ({ ...hour, weatherCode: 99 }));
    const conditions = {
      ...goConditions(),
      loadedAt: night,
      evaluatedAt: night + MAX_FORECAST_AGE_MS,
      hours: forecast,
      headline: headlineFor(forecast, spot, night),
    };
    const text = visibleText(render(createElement(HomeView, { conditions })));
    expect(text).not.toContain(THUNDERSTORM_NOTICE);
    expect(text).not.toContain(FIRST_LIGHT_THUNDERSTORM_NOTICE);
  });

  it.each(THEME_IDS)('offers a 24-hour chart and seven selectable day slots on %s', (themeId) => {
    const conditions = goConditions();
    const html = render(createElement(HomeView, { conditions }), themeId);
    expect(html).toContain('role="slider"');
    expect(html).toContain('aria-valuemax="23"');
    expect(html.indexOf('The week ahead')).toBeLessThan(html.indexOf('Next 24 hours'));
    expect(html.indexOf('data-testid="hourly-waves"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-testid="hourly-waves"')).toBeLessThan(html.indexOf('The week ahead'));
    expect(html.indexOf('surf-day-2026-07-07')).toBeLessThan(html.indexOf('aria-valuemax="23"'));

    expect(html.match(/data-testid="surf-day-\d{4}-\d{2}-\d{2}"/g)).toHaveLength(7);
    expect(html).toMatch(
      /<button[^>]*aria-expanded="false"[^>]*aria-controls="[^"]+"[^>]*data-testid="surf-day-2026-07-05"/
    );
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*data-testid="surf-day-2026-07-07"/);
    const expired = render(
      createElement(HomeView, {
        conditions: { ...conditions, evaluatedAt: NOW + MAX_FORECAST_AGE_MS },
      }),
      themeId
    );
    expect(expired).not.toContain('data-testid="surf-day-');
    expect(expired).not.toContain('role="slider"');
  });

  it('shows plain per-day facts in the week strip', () => {
    const text = visibleText(render(createElement(HomeView, { conditions: goConditions() })));
    expect(text).toContain('The week ahead');
    expect(text).toContain('9s');
    expect(text).toContain('1.9m OD Malin');
    expect(text).not.toMatch(/MSL|mean sea level/i);
    expect(text).toContain('sunrise');
    expect(text).toContain('sunset');
  });

  it('opens the about page and beach check log through the client router', () => {
    const html = render(createElement(HomeView, { conditions: goConditions() }));
    expect(html).toMatch(/href="\/about"[^>]*data-router="next"[^>]*>About this information<\/a>/);
    expect(html).toMatch(
      /href="\/log\?spot=donabate"[^>]*data-router="next"[^>]*>Been to the beach\? Add a quick check<\/a>/
    );
    expect(html).toContain('regional sea estimates');
    expect(html).toContain('information, not advice');
    expect(html).toContain('spot-picker');
    expect(html).toContain('surf-alerts:Donabate');
  });

  it('shows the surf night screen after dark with first light as facts', () => {
    const night = Date.parse('2026-07-04T01:30:00Z');
    const dark: SpotConditions = {
      ...goConditions(),
      headline: headlineFor(hours, spot, night),
    };
    expect(dark.headline.kind).toBe('dark');
    const html = render(createElement(HomeView, { conditions: dark }));
    expect(html).toContain('data-testid="dark-hero"');
    const text = visibleText(html);
    expect(text).toContain('Dark now');
    expect(text).not.toMatch(VERDICT_WORDS);
  });

  it('shows stars only with the moon and keeps wind legible over the dark water', () => {
    vi.useFakeTimers({ now: Date.parse('2026-01-03T23:00:00Z'), toFake: ['Date'] });
    try {
      const home = createElement(HomeView, { conditions: goConditions() });
      expect(render(home, 'eiri').match(/data-testid="eiri-star"/g)).toHaveLength(9);
      expect(render(home, 'dawn-v1')).not.toContain('eiri-star');
      vi.setSystemTime(NOW);
      const day = render(home, 'eiri');
      expect(day).not.toContain('eiri-star');
      const ink = /color:(#[0-9a-f]{6})[^>]*>wind /i.exec(day)?.[1];
      const water = /data-testid="eiri-hero" style="[^"]*?background:(#[0-9a-f]{6})/i.exec(
        day
      )?.[1];
      if (ink === undefined || water === undefined) throw new Error('Wind or water colour missing');
      expect(contrast(ink, water)).toBeGreaterThanOrEqual(4.5);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the Éirí sky and moon behind the same night words after dark', () => {
    const night = Date.parse('2026-07-04T01:30:00Z');
    vi.useFakeTimers({ now: night, toFake: ['Date'] });
    try {
      const dark: SpotConditions = {
        ...goConditions(),
        headline: headlineFor(hours, spot, night),
      };
      const html = render(createElement(HomeView, { conditions: dark }), 'eiri');
      expect(html).toContain('data-testid="dark-hero"');
      expect(html).toContain('data-testid="eiri-disc"');
      expect(html).toContain('data-disc="moon"');
      expect(html).toContain('data-testid="night-horizon"');
      expect(html).not.toContain('rgba(255, 236, 200, 0.9)');
      // The moon is drawn in tonight's phase, not as a plain disc.
      expect(html).toMatch(
        /data-moon-phase="(new|waxing crescent|first quarter|waxing gibbous|full|waning gibbous|last quarter|waning crescent)"/
      );
      const text = visibleText(html);
      expect(text).toContain('Dark now');
      expect(text).toContain('Sunrise is at');
      expect(text).toContain('First light');
      expect(text).not.toMatch(VERDICT_WORDS);
      // The night screen drops the live stat chips: nobody should be in the water.
      expect(text).not.toContain('Waves now');

      const plain = render(createElement(HomeView, { conditions: dark }), 'dawn-v1');
      const nightWords = text.slice(text.indexOf('Dorcha'), text.indexOf('First light'));
      expect(nightWords).toContain('Sunrise is at');
      expect(visibleText(plain)).toContain(nightWords);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never shows a tide that has already turned as the next tide on the Éirí hero', () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    try {
      const cached: SpotConditions = {
        ...goConditions(),
        // A cached response still leads with the morning low that has passed.
        tides: [
          { time: '2026-07-04T06:10:00Z', kind: 'low', heightM: -1.7 },
          { time: '2026-07-04T15:00:00Z', kind: 'high', heightM: 1.9 },
        ],
      };
      const text = visibleText(render(createElement(HomeView, { conditions: cached }), 'eiri'));
      expect(text).toContain('Waves now');
      expect(text).toContain('high tide');
      expect(text).not.toContain('low tide');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    { night: '2026-07-15T01:30:00Z', phase: 'new', lit: false },
    { night: '2026-07-29T01:30:00Z', phase: 'full', lit: true },
  ])(
    'draws the $phase moon with its lit face only when the moon is lit',
    ({ night, phase, lit }) => {
      const dark: SpotConditions = {
        ...goConditions(),
        headline: headlineFor(hours, spot, Date.parse('2026-07-04T01:30:00Z')),
      };
      vi.useFakeTimers({ now: Date.parse(night), toFake: ['Date'] });
      try {
        const html = render(createElement(HomeView, { conditions: dark }), 'eiri');
        expect(html).toContain(`data-moon-phase="${phase}"`);
        // The lit part and its craters, which only show on the lit side.
        expect(html.includes('fill="#E9EDF2"')).toBe(lit);
        expect(html.includes('fill="#B7C1CE"')).toBe(lit);
      } finally {
        vi.useRealTimers();
      }
    }
  );

  it('shows Unknown and no board tag when the current hour is missing', () => {
    const base = goConditions();
    const missing: SpotConditions = {
      ...base,
      headline: { kind: 'none' },
      forecastStatus: 'unknown',
    };
    delete missing.currentHour;
    delete missing.board;
    for (const themeId of THEME_IDS) {
      const text = visibleText(render(createElement(HomeView, { conditions: missing }), themeId));
      expect(text).toContain('Current conditions unavailable');
      expect(text).toContain('Unknown');
      expect(text).not.toMatch(/\bBoard\b/);
      expect(text).not.toMatch(/Longboard|Foamie|SUP\b/);
      expect(text).not.toMatch(VERDICT_WORDS);
    }
  });

  it('keeps the footer to about, privacy and terms, with the safety notice', () => {
    const html = render(createElement(AppFooter));
    expect(html.match(/<li>/g)).toHaveLength(3);
    for (const path of ['/about', '/privacy', '/terms']) expect(html).toContain(`href="${path}"`);
    expect(html).not.toContain('snamh.app');
    expect(html).toContain('In an emergency call 112 or 999 and ask for the Coast Guard.');
  });
});

it('drives the Éirí buoy from the current period and holds it still without a reading', () => {
  const conditions = goConditions();
  const live = render(createElement(HomeView, { conditions }), 'eiri');
  expect(live).toContain('--cycle:9000ms');
  expect(live.match(/class="tonnta-sea-band"/g)).toHaveLength(3);
  delete conditions.currentHour;
  const missing = render(createElement(HomeView, { conditions }), 'eiri');
  expect(missing).toContain('--cycle:0ms');
  expect(missing).not.toContain('class="coast-fall"');
});
