import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('The selected hour says when the forecast was read', () => {
  it('is drawn beside the parts, from the time the source was read', () => {
    const strip = readFileSync(new URL('../components/hourly-waves.tsx', import.meta.url), 'utf8');
    const screen = readFileSync(
      new URL('../components/native-surf-forecast.tsx', import.meta.url),
      'utf8'
    );
    expect(strip).toContain('seaComponentLines(selected.conditions)');
    expect(strip).toContain('{seaFreshnessLine(readAt, timezone)}');
    expect(screen).toContain('readAt={outlook.forecastReadAt}');
    expect(screen).toContain(
      'surfForecastAt(outlook.forecastHours, spot, outlook.forecastReadAt, clock)'
    );
  });
});
