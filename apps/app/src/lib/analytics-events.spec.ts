import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { getSpot } from '@tonnta/data';
import type { Spot } from '@tonnta/types';

import { outlookViewed } from './analytics-events';
import type { SpotOutlook } from './conditions';

const feature = await loadFeature('./analytics-events.feature');

function donabate(): Spot {
  const spot = getSpot('donabate');
  if (spot === undefined) throw new Error('donabate missing');
  return spot;
}

function outlook(): SpotOutlook {
  return {
    spot: donabate(),
    loadedAt: Date.now(),
    forecastReadAt: Date.now(),
    forecastHours: [],
    headline: { kind: 'none' },
    tides: [],
    swimNow: { verdict: 'no', reason: 'fixture', nearHighTide: false },
    swimWindows: [],
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Opening the outlook records the spot and no rating', ({ Given, Then }) => {
    let source: SpotOutlook | undefined;
    Given('an outlook at Donabate', () => {
      source = outlook();
    });
    Then('the outlook_viewed event carries only spot "donabate"', () => {
      if (source === undefined) throw new Error('no outlook');
      expect(outlookViewed(source)).toEqual({ spot: 'donabate' });
    });
  });
});
