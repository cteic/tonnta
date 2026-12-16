import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { irishBreaks } from './irish-breaks';
import { SPOTS } from './spots';

const feature = await loadFeature('./irish-breaks.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('Local forecasts and regional surf guides share one catalogue', ({ Then, And }) => {
    Then('each Irish forecast appears once at its own coordinates', () => {
      const forecast = irishBreaks.filter((pin) => pin.spotId !== undefined);
      const local = SPOTS.filter((spot) => spot.timezone !== 'Atlantic/Canary');
      expect(forecast).toHaveLength(local.length);
      for (const { id, latitude, longitude, name } of local) {
        expect(forecast).toContainEqual(
          expect.objectContaining({ spotId: id, latitude, longitude, name })
        );
      }
    });
    And('each guide has a unique link and an Irish coastal location', () => {
      const links = irishBreaks.flatMap((pin) => (pin.sourceUrl ? [pin.sourceUrl] : []));
      expect(links).toHaveLength(146);
      expect(new Set(links).size).toBe(links.length);
      for (const pin of irishBreaks) {
        expect(pin.latitude).toBeGreaterThan(51.3);
        expect(pin.latitude).toBeLessThan(55.5);
        expect(pin.longitude).toBeGreaterThan(-10.7);
        expect(pin.longitude).toBeLessThan(-5.3);
        if (pin.spotId === undefined)
          expect(pin.sourceUrl?.startsWith('https://www.surf-forecast.com/breaks/')).toBe(true);
      }
    });
    And('a neighbouring break cannot borrow a forecast', () => {
      expect(irishBreaks.find((pin) => pin.name === 'Easky Right')?.spotId).toBeUndefined();
      expect(irishBreaks.find((pin) => pin.alias === 'Easky Left')?.spotId).toBe('easkey-left');
      expect(irishBreaks.find((pin) => pin.name === 'Doonloughan')?.region).toBe('County Galway');
      expect(irishBreaks.find((pin) => pin.name === 'Castlerock')?.region).toBe('County Derry');
    });
  });
});
