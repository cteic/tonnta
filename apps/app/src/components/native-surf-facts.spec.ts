import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { OPEN_METEO_CREDIT_LINKS } from '../lib/open-meteo-credit';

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
    expect(hero).toContain('<ForecastSource spot={spot} loadedAt={loadedAt} />');
    expect(hero).toContain('Linking.openURL(link.url)');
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
