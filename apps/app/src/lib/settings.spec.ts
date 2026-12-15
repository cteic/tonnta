import { readFileSync } from 'node:fs';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { getSpot } from '@tonnta/data';

import type { AppSettings } from './settings';
import {
  APP_SPOTS,
  appSpot,
  DATA_SOURCES,
  parseSettings,
  resolveTheme,
  spotPlace,
  spotTitle,
  statusBarStyleFor,
  versionLabel,
} from './settings';

const feature = await loadFeature('./settings.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('A new install keeps the Dawn theme', ({ Given, When, Then }) => {
    let saved: unknown;
    let settings: AppSettings | undefined;
    Given('no settings have been saved', () => {
      saved = undefined;
    });
    When('the settings are read', () => {
      settings = parseSettings(saved);
    });
    Then('the theme preference is Dawn', () => {
      expect(settings?.theme).toBe('dawn');
    });
  });

  Scenario('A damaged settings file falls back to the default', ({ Given, When, Then }) => {
    let saved: unknown;
    let settings: AppSettings | undefined;
    Given('the saved settings name a theme the app does not know', () => {
      saved = { theme: 'neon' };
    });
    When('the settings are read', () => {
      settings = parseSettings(saved);
    });
    Then('the theme preference is Dawn', () => {
      expect(settings?.theme).toBe('dawn');
    });
  });

  Scenario("Match my phone follows the phone's colour scheme", ({ Given, Then, And }) => {
    Given('the theme preference is Match my phone', () => undefined);
    Then('a phone in light mode draws the Day theme', () => {
      expect(resolveTheme('system', 'light')).toBe('day');
    });
    And('a phone in dark mode draws the Dawn theme', () => {
      expect(resolveTheme('system', 'dark')).toBe('dawn');
    });
    And('a phone with no preference draws the Dawn theme', () => {
      expect(resolveTheme('system', null)).toBe('dawn');
    });
  });

  Scenario("A chosen theme ignores the phone's colour scheme", ({ Given, Then }) => {
    Given('the theme preference is Day', () => undefined);
    Then('a phone in dark mode draws the Day theme', () => {
      expect(resolveTheme('day', 'dark')).toBe('day');
    });
  });

  Scenario(
    'The Dawn theme keeps the status bar readable on a phone in light mode',
    ({ Given, Then, And }) => {
      Given('the theme preference is Dawn', () => undefined);
      Then('a phone in light mode draws light status bar icons', () => {
        expect(statusBarStyleFor(resolveTheme('dawn', 'light'))).toBe('light');
        expect(statusBarStyleFor('day')).toBe('dark');
      });
      And('the navigation stack is given the same status bar style', () => {
        const layout = readFileSync(new URL('../../app/_layout.tsx', import.meta.url), 'utf8');
        expect(layout).toContain('statusBarStyle: statusBarStyleFor(theme)');
      });
    }
  );

  Scenario('The version line names the code that is running', ({ Given, Then, And }) => {
    const base = { appVersion: '1.0.0', buildNumber: '4' };
    Given('app version 1.0.0, build 4', () => undefined);
    Then('the store build reads "1.0.0 (4) · built in"', () => {
      expect(versionLabel({ ...base, updateId: null, isEmbeddedLaunch: true })).toBe(
        '1.0.0 (4) · built in'
      );
    });
    And('an over-the-air update reads "1.0.0 (4) · update 3f2a9c01"', () => {
      expect(
        versionLabel({
          ...base,
          updateId: '3f2a9c01-77b0-4c1e-9d1a-0a6b2c9e5f10',
          isEmbeddedLaunch: false,
        })
      ).toBe('1.0.0 (4) · update 3f2a9c01');
    });
  });

  Scenario('Every data source is credited with its licence', ({ Then }) => {
    Then('Open-Meteo and the Marine Institute are listed under CC BY 4.0', () => {
      expect(DATA_SOURCES.map((source) => [source.name, source.licence])).toEqual([
        ['Open-Meteo', 'CC BY 4.0'],
        ['Marine Institute', 'CC BY 4.0'],
      ]);
    });
  });
  Scenario('A new install shows Donabate', ({ Given, When, Then }) => {
    let settings: AppSettings | undefined;
    Given('no settings have been saved', () => undefined);
    When('the settings are read', () => {
      settings = parseSettings(undefined);
    });
    Then('the spot is Donabate', () => {
      expect(settings?.spotId).toBe('donabate');
    });
  });

  Scenario(
    'A saved spot the app no longer offers falls back to Donabate',
    ({ Given, When, Then }) => {
      let saved: unknown;
      let settings: AppSettings | undefined;
      Given('the saved settings name the spot "corralejo"', () => {
        saved = { theme: 'day', spotId: 'corralejo' };
      });
      When('the settings are read', () => {
        settings = parseSettings(saved);
      });
      Then('the spot is Donabate', () => {
        expect(settings).toEqual({ theme: 'day', spotId: 'donabate' });
      });
    }
  );

  Scenario('A saved Irish spot is kept', ({ Given, When, Then }) => {
    let saved: unknown;
    let settings: AppSettings | undefined;
    Given('the saved settings name the spot "lahinch"', () => {
      saved = { theme: 'dawn', spotId: 'lahinch' };
    });
    When('the settings are read', () => {
      settings = parseSettings(saved);
    });
    Then('the spot is Lahinch', () => {
      expect(appSpot(settings?.spotId ?? '').name).toBe('Lahinch');
    });
  });

  Scenario('The app offers the Irish spots only', ({ Then, And }) => {
    Then('every offered spot is in Ireland', () => {
      expect(APP_SPOTS.length).toBeGreaterThan(1);
      expect(APP_SPOTS.every((spot) => spot.country === 'IE')).toBe(true);
    });
    And('Donabate is offered', () => {
      expect(APP_SPOTS.map((spot) => spot.id)).toContain('donabate');
    });
  });

  Scenario('The home header puts the Irish name first', ({ Then, And }) => {
    Then('Donabate reads "Domhnach Bat · Donabate"', () => {
      expect(spotTitle(appSpot('donabate'))).toBe('Domhnach Bat · Donabate');
    });
    And('a spot with no Irish name reads as its English name', () => {
      const strandhill = getSpot('strandhill');
      if (strandhill === undefined) throw new Error('Strandhill missing');
      expect(spotTitle(strandhill)).toBe('Strandhill');
    });
  });

  Scenario('The spot list says where each spot is', ({ Then, And }) => {
    Then("Donabate's place puts its Irish name before its region", () => {
      const donabate = appSpot('donabate');
      expect(spotPlace(donabate)).toBe(`Domhnach Bat · ${donabate.region}`);
    });
    And('a spot with no Irish name shows its region alone', () => {
      const strandhill = getSpot('strandhill');
      if (strandhill === undefined) throw new Error('Strandhill missing');
      expect(spotPlace(strandhill)).toBe(strandhill.region);
    });
  });
});
