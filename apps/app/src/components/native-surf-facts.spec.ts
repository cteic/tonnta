import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const hero = readFileSync(new URL('./surf-hero.tsx', import.meta.url), 'utf8');
const outlook = readFileSync(new URL('./native-surf-forecast.tsx', import.meta.url), 'utf8');

describe('Native surf facts presentation', () => {
  it('keeps the day and first-light measurements without rendering a board or classifying the sea', () => {
    expect(hero).toContain('testID="surf-wave-height"');
    expect(hero).toContain('surfFactsLine(surfHourFacts(firstLight))');
    expect(hero).not.toMatch(/\b(?:assessHour|boardTag|seaStateFor)\b|surf-board|surf-sea-state/);
  });

  it('gives the same time and measured forecast facts to screen readers as the day drawer displays', () => {
    expect(outlook).toContain('<Body muted>{hour.facts}</Body>');
    expect(outlook).toContain(
      'accessibilityLabel={`${formatHour(hour.time, timezone)}. ${hour.facts}`}'
    );
    expect(outlook).not.toContain('hour.seaState');
  });
});
