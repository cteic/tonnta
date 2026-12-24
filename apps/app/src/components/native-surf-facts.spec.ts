import type { ReactElement, ReactNode } from 'react';
import { createElement, isValidElement } from 'react';

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

import { getSpot, solarScene } from '@tonnta/data';

import { OPEN_METEO_CREDIT_LINKS } from '../lib/open-meteo-credit';

interface DrawnProps {
  testID?: string;
  accessibilityRole?: string;
  onPress?: () => void;
  children?: ReactNode;
}

const { openURL } = vi.hoisted(() => ({ openURL: vi.fn(() => Promise.resolve()) }));

vi.mock('react-native', () => ({ Linking: { openURL }, Pressable: 'Pressable' }));
vi.mock('@tonnta/ui', () => ({
  colors: { seaMarginal: '#000000' },
  Text: 'Text',
  XStack: 'XStack',
  YStack: 'YStack',
}));
vi.mock('./eiri-sky', () => ({
  EiriSea: 'EiriSea',
  EiriSky: 'EiriSky',
  SEA_BANDS_TALL: 0,
  WATER_TEXT: '#ffffff',
  WATER_TEXT_MUTED: '#cccccc',
}));

const { SurfHero } = await import('./surf-hero');

function isComponent(type: unknown): type is (props: DrawnProps) => ReactNode {
  return typeof type === 'function';
}

/** Every native element a node draws, with its own components called through. */
function drawn(node: ReactNode): ReactElement<DrawnProps>[] {
  if (Array.isArray(node)) return node.flatMap(drawn);
  if (!isValidElement<DrawnProps>(node)) return [];
  if (isComponent(node.type)) return drawn(node.type(node.props));
  return [node, ...drawn(node.props.children)];
}

const hero = readFileSync(new URL('./surf-hero.tsx', import.meta.url), 'utf8');
const outlook = readFileSync(new URL('./native-surf-forecast.tsx', import.meta.url), 'utf8');

describe('Native surf facts presentation', () => {
  it('keeps the day and first-light measurements without classifying the sea', () => {
    expect(hero).toContain('testID="surf-wave-height"');
    expect(hero).toContain('surfFactsLine(surfHourFacts(firstLight))');
    expect(hero).not.toMatch(/\bseaStateFor\b|surf-sea-state/);
  });

  it('keeps the board as a plain tag, shown only when the engine picks one', () => {
    expect(hero).toContain('testID="surf-board"');
    expect(hero).toContain(
      'boardTag(hour === undefined ? undefined : assessHour(hour, spot).board)'
    );
    expect(hero).toContain('tag === undefined ? null');
  });

  it('links to Open-Meteo and its licence beside the forecast', () => {
    expect(OPEN_METEO_CREDIT_LINKS.map((link) => link.url)).toEqual([
      'https://open-meteo.com/',
      'https://creativecommons.org/licenses/by/4.0/',
    ]);
    const spot = getSpot('donabate');
    if (spot === undefined) throw new Error('The Donabate spot is missing');
    const loadedAt = Date.parse('2026-06-21T12:00:00Z');
    const elements = drawn(
      createElement(SurfHero, {
        spot,
        scene: solarScene(new Date(loadedAt), spot.latitude, spot.longitude),
        current: undefined,
        dark: false,
        sunrise: undefined,
        firstLight: undefined,
        buoy: undefined,
        now: loadedAt,
        nextTide: undefined,
        loadedAt,
      })
    );
    for (const link of OPEN_METEO_CREDIT_LINKS) {
      const drawnLink = elements.find((element) => element.props.testID === link.testID);
      expect(drawnLink?.type, link.testID).toBe('Pressable');
      expect(drawnLink?.props.accessibilityRole).toBe('link');
      expect(drawn(drawnLink).map((element) => element.props.children)).toContain(link.label);
      drawnLink?.props.onPress?.();
      expect(openURL).toHaveBeenLastCalledWith(link.url);
    }
    expect(openURL).toHaveBeenCalledTimes(OPEN_METEO_CREDIT_LINKS.length);
  });

  it('gives the same time and measured forecast facts to screen readers as the day drawer displays', () => {
    expect(outlook).toContain('<Body muted>{hour.facts}</Body>');
    expect(outlook).toContain(
      'accessibilityLabel={`${formatHour(hour.time, timezone)}. ${hour.facts}`}'
    );
    expect(outlook).not.toContain('hour.seaState');
  });
});

describe('Web path and tide datum show facts only', () => {
  const screen = readFileSync(new URL('../../app/index.tsx', import.meta.url), 'utf8');
  const swimOutlook = readFileSync(new URL('./outlook-view.tsx', import.meta.url), 'utf8');
  const darkHero = readFileSync(new URL('./dark-hero.tsx', import.meta.url), 'utf8');
  const tideCard = readFileSync(new URL('./live-tide-card.tsx', import.meta.url), 'utf8');

  it('sends surf on the web build to the same facts screen as native', () => {
    expect(screen).toMatch(/if \(mode === 'surf'\) \{\s*const outlook =/);
    expect(screen).not.toContain("Platform.OS !== 'web' && mode === 'surf'");
  });

  it('keeps no verdict hero, verdict label or next good window in the outlook view', () => {
    for (const source of [swimOutlook, darkHero]) {
      expect(source).not.toMatch(/VERDICT_LABEL|VerdictHero|nextGoodWindow|Next good window/);
    }
    expect(swimOutlook).not.toMatch(/No GO window|GO is a forecast possibility/);
  });

  it('labels live tide heights relative to OD Malin, not mean sea level', () => {
    expect(tideCard).toContain('Heights relative to OD Malin.');
    expect(tideCard).not.toMatch(/mean sea level/i);
  });
});
