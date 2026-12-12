import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { TideEvent } from '@tonnta/types';

import type { TideDay } from './tide-days';
import {
  signedHeight,
  tideDays,
  tideRowLabel,
  tideStationLabel,
  tideTableStatus,
} from './tide-days';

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

  Scenario('Station IDs read as place names', ({ Then, And }) => {
    Then('"Union_Hall" reads "Union Hall"', () => {
      expect(tideStationLabel('Union_Hall')).toBe('Union Hall');
    });
    And('"Skerries" reads "Skerries"', () => {
      expect(tideStationLabel('Skerries')).toBe('Skerries');
    });
  });

  Scenario(
    'Tomorrow is the next calendar day when the clocks go back',
    ({ Given, When, Then, And }) => {
      let days: TideDay[] = [];
      const autumn: TideEvent[] = [
        { time: '2026-10-25T06:10:00Z', kind: 'high', heightM: 1.7 },
        { time: '2026-10-26T07:02:00Z', kind: 'high', heightM: 1.8 },
      ];
      Given('tide predictions for 25 and 26 October 2026', () => undefined);
      When('the tide days are built at 00:30 Irish time on 25 October', () => {
        days = tideDays(autumn, TZ, Date.parse('2026-10-24T23:30:00Z'));
      });
      Then('today is 25 October and tomorrow is 26 October', () => {
        expect(days.map((day) => day.date)).toEqual(['2026-10-25', '2026-10-26']);
      });
      And('tomorrow lists its turn', () => {
        expect(days[1]?.rows.map((row) => row.time)).toEqual(['2026-10-26T07:02:00Z']);
      });
    }
  );

  Scenario(
    'Tomorrow is the next calendar day when the clocks go forward',
    ({ Given, When, Then }) => {
      let days: TideDay[] = [];
      Given('tide predictions for 28 and 29 March 2026', () => undefined);
      When('the tide days are built at 00:30 Irish time on 28 March', () => {
        days = tideDays([], TZ, Date.parse('2026-03-28T00:30:00Z'));
      });
      Then('today is 28 March and tomorrow is 29 March', () => {
        expect(days.map((day) => day.date)).toEqual(['2026-03-28', '2026-03-29']);
      });
    }
  );

  Scenario(
    'A turn reads aloud with its time, height and whether it has passed',
    ({ Then, And }) => {
      Then(
        'a passed high at 04:58 reads "High tide at 04:58, +1.9 m against mean sea level, passed"',
        () => {
          expect(
            tideRowLabel(
              { time: '2026-12-09T04:58:00Z', kind: 'high', height: '+1.9 m', past: true },
              '04:58'
            )
          ).toBe('High tide at 04:58, +1.9 m against mean sea level, passed');
        }
      );
      And('a coming low at 11:12 reads "Low tide at 11:12, −1.9 m against mean sea level"', () => {
        expect(
          tideRowLabel(
            { time: '2026-12-09T11:12:00Z', kind: 'low', height: '−1.9 m', past: false },
            '11:12'
          )
        ).toBe('Low tide at 11:12, −1.9 m against mean sea level');
      });
    }
  );

  Scenario('The screen says what it is waiting for', ({ Then, And }) => {
    const loaded = tideDays(TIDES, TZ, NOW);
    const empty = tideDays([], TZ, NOW);
    Then('a spot without a station shows no predictions', () => {
      expect(tideTableStatus(false, true, false, empty)).toBe('no-station');
    });
    And('predictions not yet loaded show as loading', () => {
      expect(tideTableStatus(true, false, false, empty)).toBe('loading');
    });
    And('loaded predictions with no turns show as unavailable', () => {
      expect(tideTableStatus(true, true, false, empty)).toBe('unavailable');
    });
    And('a failed load with nothing held shows as unavailable', () => {
      expect(tideTableStatus(true, false, true, empty)).toBe('unavailable');
    });
    And('loaded turns show the table', () => {
      expect(tideTableStatus(true, true, false, loaded)).toBe('ready');
    });
  });
});
