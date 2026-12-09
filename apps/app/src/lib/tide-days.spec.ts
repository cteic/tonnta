import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { TideEvent } from '@tonnta/types';

import type { TideDay } from './tide-days';
import { signedHeight, tideDays, tideStationLabel } from './tide-days';

const feature = await loadFeature('./tide-days.feature');

const TZ = 'Europe/Dublin';

/** Three days of turns; Irish time equals UTC in December. */
const TIDES: TideEvent[] = [
  { time: '2026-12-09T04:58:00Z', kind: 'high', heightM: 1.94 },
  { time: '2026-12-09T11:12:00Z', kind: 'low', heightM: -1.86 },
  { time: '2026-12-09T17:20:00Z', kind: 'high', heightM: 1.71 },
  { time: '2026-12-09T23:31:00Z', kind: 'low', heightM: -1.6 },
  { time: '2026-12-10T05:41:00Z', kind: 'high', heightM: 1.88 },
  { time: '2026-12-10T11:55:00Z', kind: 'low', heightM: -1.8 },
  { time: '2026-12-10T18:02:00Z', kind: 'high', heightM: 1.66 },
  { time: '2026-12-10T23:59:00Z', kind: 'low', heightM: -1.55 },
  { time: '2026-12-11T06:20:00Z', kind: 'high', heightM: 1.8 },
];

const NOW = Date.parse('2026-12-09T10:30:00Z');

function hhmm(iso: string): string {
  return iso.slice(11, 16);
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Highs and lows are grouped into today and tomorrow', ({ Given, When, Then, And }) => {
    let days: TideDay[] = [];
    Given('the tide predictions for Donabate on 9 December 2026', () => undefined);
    When('the tide days are built at 10:30 Irish time', () => {
      days = tideDays(TIDES, TZ, NOW);
    });
    Then('today lists the 04:58 high, 11:12 low, 17:20 high and 23:31 low', () => {
      expect(days[0]?.label).toBe('Today');
      expect(days[0]?.rows.map((row) => `${hhmm(row.time)} ${row.kind}`)).toEqual([
        '04:58 high',
        '11:12 low',
        '17:20 high',
        '23:31 low',
      ]);
    });
    And('tomorrow lists its four turns', () => {
      expect(days[1]?.label).toBe('Tomorrow');
      expect(days[1]?.rows).toHaveLength(4);
    });
    And('turns after tomorrow are left out', () => {
      expect(days.flatMap((day) => day.rows).map((row) => row.time)).not.toContain(
        '2026-12-11T06:20:00Z'
      );
    });
  });

  Scenario('Turns that have passed are marked', ({ Given, When, Then, And }) => {
    let days: TideDay[] = [];
    Given('the tide predictions for Donabate on 9 December 2026', () => undefined);
    When('the tide days are built at 10:30 Irish time', () => {
      days = tideDays(TIDES, TZ, NOW);
    });
    Then('the 04:58 high is marked as past', () => {
      expect(days[0]?.rows[0]?.past).toBe(true);
    });
    And('the 11:12 low is not', () => {
      expect(days[0]?.rows[1]?.past).toBe(false);
    });
  });

  Scenario('Heights are signed against mean sea level', ({ Then, And }) => {
    Then('1.94 m reads "+1.9 m"', () => {
      expect(signedHeight(1.94)).toBe('+1.9 m');
    });
    And('-1.86 m reads "−1.9 m"', () => {
      expect(signedHeight(-1.86)).toBe('−1.9 m');
    });
    And('0.02 m reads "0.0 m"', () => {
      expect(signedHeight(0.02)).toBe('0.0 m');
    });
  });

  Scenario('Modelled stations say so', ({ Then, And }) => {
    Then('"Lahinch_MODELLED" reads "Lahinch (modelled)"', () => {
      expect(tideStationLabel('Lahinch_MODELLED')).toBe('Lahinch (modelled)');
    });
    And('"Union_Hall" reads "Union Hall"', () => {
      expect(tideStationLabel('Union_Hall')).toBe('Union Hall');
    });
  });
});
