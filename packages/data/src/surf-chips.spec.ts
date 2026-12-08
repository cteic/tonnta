import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { BuoyObservation, HourlyConditions, TideEvent, WindState } from '@tonnta/types';

import type { SurfChip } from './surf-facts';
import { buoyChip, nextTideAfter, surfChips, tideChip } from './surf-facts';
import { formatHour } from './time-format';

const feature = await loadFeature('./surf-chips.feature');

const TIMEZONE = 'Europe/Dublin';

const TIDES: TideEvent[] = [
  { time: '2026-11-30T06:10:00Z', kind: 'low', heightM: -1.4 },
  { time: '2026-11-30T12:25:00Z', kind: 'high', heightM: 1.6 },
];

function buoyOf(waveHeightM: number | undefined): BuoyObservation {
  return {
    stationId: 'M5',
    time: '2026-11-30T09:00:00Z',
    ...(waveHeightM === undefined ? {} : { waveHeightM }),
    windSpeedKmh: 20,
    source: 'marine-institute',
  };
}

function hourOf(
  waveHeightM: number,
  wavePeriodS: number,
  windSpeedKmh: number,
  windState: WindState
): HourlyConditions {
  return {
    time: '2026-11-30T10:00:00Z',
    waveHeightM,
    wavePeriodS,
    waveDirectionDeg: 90,
    windSpeedKmh,
    windGustKmh: windSpeedKmh + 8,
    windDirectionDeg: 250,
    windState,
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'The chips show waves with period and wind with its short state',
    ({ Given, When, Then }) => {
      let hour: HourlyConditions | undefined;
      let chips: SurfChip[] = [];
      Given('a 1.4 m sea at 6 s with 27 km/h cross-off wind', () => {
        hour = hourOf(1.4, 6, 27, 'cross-off');
      });
      When('I build the surf chips', () => {
        if (hour === undefined) throw new Error('no hour');
        chips = surfChips(hour);
      });
      Then('the chips read "1.4m" "@ 6s" and "27" "km/h x-off"', () => {
        expect(chips).toEqual([
          { value: '1.4m', label: '@ 6s' },
          { value: '27', label: 'km/h x-off' },
        ]);
      });
    }
  );

  Scenario('Cross-shore wind is shortened to fit a chip', ({ Given, When, Then }) => {
    let hour: HourlyConditions | undefined;
    let chips: SurfChip[] = [];
    Given('a 0.8 m sea at 9 s with 15 km/h cross wind', () => {
      hour = hourOf(0.8, 9, 15, 'cross');
    });
    When('I build the surf chips', () => {
      if (hour === undefined) throw new Error('no hour');
      chips = surfChips(hour);
    });
    Then('the wind chip label is "km/h cross"', () => {
      expect(chips[1]?.label).toBe('km/h cross');
    });
  });

  Scenario('The buoy chip shows a recent offshore reading', ({ Given, When, Then }) => {
    let buoy: BuoyObservation | undefined;
    let chip: SurfChip | undefined;
    Given('the M5 buoy reads 1.23 m waves', () => {
      buoy = buoyOf(1.23);
    });
    When('I build the buoy chip', () => {
      chip = buoyChip(buoy, Date.parse('2026-11-30T10:00:00Z'));
    });
    Then('the chip reads "1.23 m" "M5 buoy"', () => {
      expect(chip).toEqual({ value: '1.23 m', label: 'M5 buoy' });
    });
  });

  Scenario('No buoy chip for old, future or invalid observation times', ({ Given, When, Then }) => {
    let buoy: BuoyObservation;
    let atCutoff: SurfChip | undefined;
    let excluded: (SurfChip | undefined)[];
    Given('the M5 buoy reads 1.23 m waves', () => {
      buoy = buoyOf(1.23);
    });
    When('I compare the observation time to the current clock', () => {
      atCutoff = buoyChip(buoy, Date.parse('2026-11-30T12:00:00Z'));
      excluded = [
        buoyChip(buoy, Date.parse('2026-11-30T12:00:00.001Z')),
        buoyChip(buoy, Date.parse('2026-11-30T08:59:59.999Z')),
        buoyChip({ ...buoy, time: 'invalid' }, Date.parse('2026-11-30T10:00:00Z')),
      ];
    });
    Then('the chip only appears for a valid observation up to three hours old', () => {
      expect(atCutoff).toEqual({ value: '1.23 m', label: 'M5 buoy' });
      expect(excluded).toEqual([undefined, undefined, undefined]);
    });
  });

  Scenario('No buoy chip when the buoy reports no waves', ({ Given, When, Then }) => {
    let buoy: BuoyObservation | undefined;
    let chip: SurfChip | undefined;
    Given('the M5 buoy reports wind but no waves', () => {
      buoy = buoyOf(undefined);
    });
    When('I build the buoy chip', () => {
      chip = buoyChip(buoy, Date.parse('2026-11-30T10:00:00Z'));
    });
    Then('there is no chip', () => {
      expect(chip).toBeUndefined();
    });
  });

  Scenario(
    "The tide chip shows the next turn in the spot's clock",
    ({ Given, And, When, Then }) => {
      let nowMs = 0;
      let chip: SurfChip | undefined;
      Given('tides of low at 06:10 UTC and high at 12:25 UTC', () => {
        nowMs = 0;
      });
      And('it is 09:00 UTC', () => {
        nowMs = Date.parse('2026-11-30T09:00:00Z');
      });
      When('I build the tide chip for the next tide', () => {
        chip = tideChip(nextTideAfter(TIDES, nowMs), TIMEZONE);
      });
      Then('the chip label is "high tide"', () => {
        expect(chip?.label).toBe('high tide');
      });
      And("the chip value is the spot's clock time of the high tide", () => {
        expect(chip?.value).toBe(formatHour('2026-11-30T12:25:00Z', TIMEZONE));
      });
    }
  );

  Scenario('No tide chip once every listed tide has passed', ({ Given, And, When, Then }) => {
    let nowMs = 0;
    let chip: SurfChip | undefined;
    Given('tides of low at 06:10 UTC and high at 12:25 UTC', () => {
      nowMs = 0;
    });
    And('it is 13:00 UTC', () => {
      nowMs = Date.parse('2026-11-30T13:00:00Z');
    });
    When('I build the tide chip for the next tide', () => {
      chip = tideChip(nextTideAfter(TIDES, nowMs), TIMEZONE);
    });
    Then('there is no chip', () => {
      expect(chip).toBeUndefined();
    });
  });
});
