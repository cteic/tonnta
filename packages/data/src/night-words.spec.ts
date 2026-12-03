import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { NightWords } from './night-words';
import { nightWords } from './night-words';
import { formatHour } from './time-format';

const feature = await loadFeature('./night-words.feature');

const TIMEZONE = 'Europe/Dublin';
const SUNRISE = '2026-11-30T08:12:00Z';

describeFeature(feature, ({ Scenario }) => {
  Scenario('A surf spot after dark gives the sunrise', ({ Given, When, Then, And }) => {
    let words: NightWords | undefined;
    Given(`it is dark at Donabate and sunrise is at ${SUNRISE}`, () => {
      // fixed sunrise, no wall clock
    });
    When('I write the surf night words', () => {
      words = nightWords('Donabate', 'surf', SUNRISE, TIMEZONE);
    });
    Then('the heading is "Dark now"', () => {
      expect(words?.heading).toBe('Dark now');
    });
    And('the body says it is dark at Donabate and gives the sunrise time', () => {
      expect(words?.body).toBe(
        `It is dark at Donabate. Sunrise is at ${formatHour(SUNRISE, TIMEZONE)}.`
      );
    });
  });

  Scenario('A swim spot after dark says there is no verdict', ({ Given, When, Then, And }) => {
    let words: NightWords | undefined;
    Given(`it is dark at Donabate and sunrise is at ${SUNRISE}`, () => {
      // fixed sunrise, no wall clock
    });
    When('I write the swim night words', () => {
      words = nightWords('Donabate', 'swim', SUNRISE, TIMEZONE);
    });
    Then('the heading is "Out of the water"', () => {
      expect(words?.heading).toBe('Out of the water');
    });
    And('the body says there is no verdict until light and gives the sunrise time', () => {
      expect(words?.body).toBe(
        `It is dark at Donabate, so there is no verdict until it is light. Sunrise is at ${formatHour(SUNRISE, TIMEZONE)}.`
      );
    });
  });

  Scenario('An unknown sunrise is left out', ({ Given, When, Then }) => {
    let words: NightWords | undefined;
    Given('it is dark at Donabate and the sunrise is unknown', () => {
      // no sunrise
    });
    When('I write the surf night words', () => {
      words = nightWords('Donabate', 'surf', undefined, TIMEZONE);
    });
    Then('the body is "It is dark at Donabate."', () => {
      expect(words?.body).toBe('It is dark at Donabate.');
    });
  });
});
