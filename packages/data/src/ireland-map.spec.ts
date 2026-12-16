import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { groupBreaks, mapPoint, searchBreaks } from './ireland-map';
import { SPOTS } from './spots';

const feature = await loadFeature('./ireland-map.feature');
describeFeature(feature, ({ Scenario }) => {
  Scenario('Explore the coastline', ({ Then }) => {
    Then('every listed spot fits on the map and belongs to exactly one marker group', () => {
      const beaches = searchBreaks('', false);
      const entries = groupBreaks(beaches).flatMap((group) => group.beaches);
      expect(entries).toHaveLength(beaches.length);
      expect(new Set(entries)).toEqual(new Set(beaches));
      for (const beach of beaches) {
        const { x, y } = mapPoint(beach);
        expect(x).toBeGreaterThan(14);
        expect(x).toBeLessThan(376);
        expect(y).toBeGreaterThan(14);
        expect(y).toBeLessThan(472);
      }
    });
  });
  Scenario('Find a forecast', ({ Then, And }) => {
    Then('the forecast filter shows all Irish forecast spots and no guide-only breaks', () => {
      expect(
        searchBreaks('', true)
          .map((b) => b.spotId)
          .sort()
      ).toEqual(
        SPOTS.filter((spot) => spot.country === 'IE')
          .map((spot) => spot.id)
          .sort()
      );
    });
    And('searching is case-insensitive and ignores accents', () => {
      expect(searchBreaks(' DÓNABATE ', false).some((b) => b.spotId === 'donabate')).toBe(true);
      expect(searchBreaks('Fuerteventura', false)).toEqual([]);
    });
  });
});
