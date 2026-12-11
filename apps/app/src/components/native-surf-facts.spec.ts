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
    expect(hero).toContain('<ForecastCredit />');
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
