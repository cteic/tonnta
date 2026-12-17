import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { classifyWind, getSpot } from '@tonnta/data';
import type { HourlyConditions, Spot } from '@tonnta/types';

import type { AlertLimits, AlertMessage } from './alerts';
import {
  alertMessage,
  firstMatchingHour,
  isCoolingDown,
  isPushServiceEndpoint,
  parseUnsubscribeEndpoint,
} from './alerts';

const feature = await loadFeature('./alerts.feature');

const donabate = getSpot('donabate');
if (donabate === undefined) {
  throw new Error('Donabate spot missing from registry');
}
const spot: Spot = donabate;

interface HourOptions {
  waveHeightM?: number;
  wavePeriodS?: number;
  windSpeedKmh?: number;
}

/** UTC times in July, when Donabate is on UTC+1 and daylight runs from about 04:00 to 20:00 UTC. */
function hour(
  day: number,
  utcHour: number,
  { waveHeightM = 0.6, wavePeriodS = 5, windSpeedKmh = 12 }: HourOptions = {}
): HourlyConditions {
  const windDirectionDeg = 250;
  return {
    time: `2026-07-${String(day).padStart(2, '0')}T${String(utcHour).padStart(2, '0')}:00:00Z`,
    waveHeightM,
    wavePeriodS,
    waveDirectionDeg: 90,
    windSpeedKmh,
    windGustKmh: 16,
    windDirectionDeg,
    windState: classifyWind(windDirectionDeg, windSpeedKmh, spot),
  };
}

const NOON_ON_THE_4TH = Date.parse('2026-07-04T11:00:00Z');
const LIMITS: AlertLimits = { minWaveM: 0.5, maxWindKmh: 25 };

/** Words and names that would turn the alert into a verdict or advice. */
const VERDICT_WORDS =
  /\b(go|good|great|epic|firing|pumping|worth|should|bring|recommend\w*|it'?s on|SUP|Foamie|Longboard)\b/i;

describeFeature(feature, ({ Scenario }) => {
  Scenario('The alert names the first hour that meets the limits', ({ Given, When, Then }) => {
    let hours: HourlyConditions[] = [];
    let named: HourlyConditions | undefined;
    Given('a matching hour this afternoon and a bigger one tomorrow morning', () => {
      hours = [hour(4, 14), hour(5, 7, { waveHeightM: 1.2 })];
    });
    When('the alert check runs at noon with limits of 0.5m waves and 25km/h wind', () => {
      named = firstMatchingHour(hours, spot, NOON_ON_THE_4TH, LIMITS);
    });
    Then('it names the afternoon hour', () => {
      expect(named?.time).toBe('2026-07-04T14:00:00Z');
    });
  });

  Scenario('An hour already under way is still named', ({ Given, When, Then }) => {
    let hours: HourlyConditions[] = [];
    let named: HourlyConditions | undefined;
    Given('matching hours from nine this morning', () => {
      hours = [8, 9, 10, 11, 12, 13].map((utcHour) => hour(4, utcHour));
    });
    When('the alert check runs at noon with limits of 0.5m waves and 25km/h wind', () => {
      named = firstMatchingHour(hours, spot, NOON_ON_THE_4TH, LIMITS);
    });
    Then('it names the noon hour', () => {
      expect(named?.time).toBe('2026-07-04T11:00:00Z');
    });
  });

  Scenario('An hour outside a limit is not named', ({ Given, When, Then }) => {
    let hours: HourlyConditions[] = [];
    let named: HourlyConditions | undefined;
    Given('an hour below the wave limit and an hour above the wind limit', () => {
      hours = [hour(4, 13, { waveHeightM: 0.4 }), hour(4, 14, { windSpeedKmh: 26 })];
    });
    When('the alert check runs at noon with limits of 0.5m waves and 25km/h wind', () => {
      named = firstMatchingHour(hours, spot, NOON_ON_THE_4TH, LIMITS);
    });
    Then('it names nothing', () => {
      expect(named).toBeUndefined();
    });
  });

  Scenario('An hour in the dark is not named', ({ Given, When, Then }) => {
    let hours: HourlyConditions[] = [];
    let named: HourlyConditions | undefined;
    Given('a matching hour after sunset tonight', () => {
      hours = [hour(4, 22), hour(4, 23)];
    });
    When('the alert check runs at noon with limits of 0.5m waves and 25km/h wind', () => {
      named = firstMatchingHour(hours, spot, NOON_ON_THE_4TH, LIMITS);
    });
    Then('it names nothing', () => {
      expect(named).toBeUndefined();
    });
  });

  Scenario('An hour more than a day away is not named', ({ Given, When, Then }) => {
    let hours: HourlyConditions[] = [];
    let named: HourlyConditions | undefined;
    Given('a matching hour the day after tomorrow', () => {
      hours = [hour(6, 9), hour(6, 10)];
    });
    When('the alert check runs at noon with limits of 0.5m waves and 25km/h wind', () => {
      named = firstMatchingHour(hours, spot, NOON_ON_THE_4TH, LIMITS);
    });
    Then('it names nothing', () => {
      expect(named).toBeUndefined();
    });
  });

  Scenario('An hour with a missing wave or wind value is not named', ({ Given, When, Then }) => {
    let hours: HourlyConditions[] = [];
    let named: HourlyConditions | undefined;
    Given('an hour with no wave height and an hour with no wind speed', () => {
      hours = [hour(4, 13, { waveHeightM: Number.NaN }), hour(4, 14, { windSpeedKmh: Number.NaN })];
    });
    When('the alert check runs at noon with limits of 0 m waves and 100km/h wind', () => {
      named = firstMatchingHour(hours, spot, NOON_ON_THE_4TH, { minWaveM: 0, maxWindKmh: 100 });
    });
    Then('it names nothing', () => {
      expect(named).toBeUndefined();
    });
  });

  Scenario("Each subscriber's own limits pick the hour", ({ Given, Then, And }) => {
    let hours: HourlyConditions[] = [];
    Given('a 0.6m hour at one and a 1.2m hour at four', () => {
      hours = [hour(4, 12, { waveHeightM: 0.6 }), hour(4, 15, { waveHeightM: 1.2 })];
    });
    Then("a subscriber asking for 0.5m is named the one o'clock hour", () => {
      expect(firstMatchingHour(hours, spot, NOON_ON_THE_4TH, LIMITS)?.time).toBe(
        '2026-07-04T12:00:00Z'
      );
    });
    And("a subscriber asking for 1.0m is named the four o'clock hour", () => {
      expect(
        firstMatchingHour(hours, spot, NOON_ON_THE_4TH, { minWaveM: 1, maxWindKmh: 25 })?.time
      ).toBe('2026-07-04T15:00:00Z');
    });
  });

  Scenario('The alert states the forecast and no verdict', ({ Given, When, Then, And }) => {
    let forecastHour: HourlyConditions | undefined;
    let message: AlertMessage | undefined;
    Given('a 1.2m hour at 9s with a 12km/h west-south-west wind on Thursday morning', () => {
      forecastHour = hour(9, 6, { waveHeightM: 1.2, wavePeriodS: 9 });
    });
    When('the alert text is written', () => {
      if (forecastHour === undefined) throw new Error('hour not set up');
      message = alertMessage(forecastHour, spot);
    });
    Then('the title is the spot and its local day and time', () => {
      expect(message?.title).toBe('Donabate · Thu 7:00');
    });
    And('the body states the waves and wind and says it is not advice', () => {
      expect(message?.body).toBe(
        'Forecast: waves 1.2m @ 9s, wind 12km/h WSW, offshore. Open-water estimate, not advice.'
      );
    });
    And('the text has no verdict, recommendation or board', () => {
      expect(message?.title).not.toMatch(VERDICT_WORDS);
      expect(message?.body).not.toMatch(VERDICT_WORDS);
    });
  });

  Scenario('A missing value in the alert text reads Unknown', ({ Given, When, Then }) => {
    let forecastHour: HourlyConditions | undefined;
    let message: AlertMessage | undefined;
    Given('a matching hour with no wave period', () => {
      forecastHour = hour(4, 13, { wavePeriodS: Number.NaN });
    });
    When('the alert text is written', () => {
      if (forecastHour === undefined) throw new Error('hour not set up');
      message = alertMessage(forecastHour, spot);
    });
    Then('the body says the period is Unknown', () => {
      expect(message?.body).toContain('waves 0.6m @ Unknown,');
    });
  });

  Scenario("Tapping the alert opens that beach's page", ({ Then, And }) => {
    Then('a Donabate alert opens the home page', () => {
      expect(alertMessage(hour(9, 6), spot).url).toBe('/');
    });
    And('a Rossnowlagh alert opens the Rossnowlagh page', () => {
      const rossnowlagh = getSpot('rossnowlagh');
      if (rossnowlagh === undefined) throw new Error('Rossnowlagh missing');
      expect(alertMessage(hour(9, 6), rossnowlagh).url).toBe('/s/rossnowlagh');
    });
  });

  Scenario('Unsubscribing needs only the endpoint', ({ Then }) => {
    Then('a body with only an endpoint is accepted and a body without one is rejected', () => {
      expect(parseUnsubscribeEndpoint({ endpoint: 'https://push.test/a' })).toBe(
        'https://push.test/a'
      );
      expect(parseUnsubscribeEndpoint({ p256dh: 'k' })).toBeUndefined();
      expect(parseUnsubscribeEndpoint('nonsense')).toBeUndefined();
    });
  });

  Scenario(
    'A subscriber is not alerted twice for an hour announced a day ahead',
    ({ Given, Then, And }) => {
      const hoursAgo = (hours: number) =>
        new Date(NOON_ON_THE_4TH - hours * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 19)
          .replace('T', ' ');
      let lastAlertedAt = '';
      Given('a subscriber alerted 13 hours ago', () => {
        lastAlertedAt = hoursAgo(13);
      });
      Then('they are still cooling down', () => {
        expect(isCoolingDown(lastAlertedAt, NOON_ON_THE_4TH)).toBe(true);
      });
      And('a subscriber alerted 25 hours ago is not', () => {
        expect(isCoolingDown(hoursAgo(25), NOON_ON_THE_4TH)).toBe(false);
        expect(isCoolingDown(null, NOON_ON_THE_4TH)).toBe(false);
      });
    }
  );

  Scenario('Only push service endpoints can subscribe', ({ Then, And }) => {
    Then('an https push service endpoint is accepted', () => {
      expect(isPushServiceEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
      expect(isPushServiceEndpoint('https://wns2-db5p.notify.windows.com/w/?token=x')).toBe(true);
    });
    And('an http endpoint, any other host and a malformed URL are rejected', () => {
      expect(isPushServiceEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false);
      expect(isPushServiceEndpoint('https://victim.example/hook')).toBe(false);
      expect(isPushServiceEndpoint('https://fcm.googleapis.com.evil.example/x')).toBe(false);
      expect(isPushServiceEndpoint('not a url')).toBe(false);
    });
  });
});
