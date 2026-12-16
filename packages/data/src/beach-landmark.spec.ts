import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { beachLandmark } from './beach-landmark';
import { SPOTS } from './spots';

const feature = await loadFeature('./beach-landmark.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('Switching Irish surf spots', ({ Then }) => {
    Then('each Irish beach has its own coastal silhouette', () => {
      const spots = SPOTS.filter((spot) => spot.timezone === 'Europe/Dublin');
      expect(spots.length).toBeGreaterThan(0);
      const scenes = spots.map((spot) => beachLandmark(spot.id));
      for (const scene of scenes) {
        expect(scene?.path).toMatch(/^M[0-9 ]+52.*Z$/);
        expect(scene?.name).toBeTruthy();
      }
      expect(new Set(scenes.map((scene) => scene?.path)).size).toBe(spots.length);
    });
  });
  Scenario('No artwork for this location', ({ Then }) => {
    Then('a foreign or unknown beach has no Irish scenery', () => {
      for (const id of ['corralejo', 'el-cotillo', 'unknown', 'constructor']) {
        expect(beachLandmark(id)).toBeUndefined();
      }
    });
  });
});
