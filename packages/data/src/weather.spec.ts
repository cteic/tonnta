import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { HourlyConditions } from '@tonnta/types';

import { BUOY_WATER, cloudColour, coastArt, skyVeil } from './coast-art';
import { forecastWeather, isThunderstorm, seaTempBand } from './weather';

const feature = await loadFeature('./weather.feature');

function luminance(hex: string): number {
  const linear = (start: number) => {
    const share = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

function withCode(weatherCode: number): HourlyConditions {
  return {
    time: '2026-07-04T12:00:00Z',
    waveHeightM: 0.5,
    wavePeriodS: 5,
    waveDirectionDeg: 90,
    windSpeedKmh: 10,
    windGustKmh: 14,
    windDirectionDeg: 250,
    windState: 'offshore',
    weatherCode,
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Thunderstorm codes are recognised', ({ Then }) => {
    Then('weather codes 95, 96 and 99 are thunderstorms and 3 and 61 are not', () => {
      expect([95, 96, 99, 3, 61].map((code) => isThunderstorm(withCode(code)))).toEqual([
        true,
        true,
        true,
        false,
        false,
      ]);
    });
  });

  Scenario('Sea temperature bands give advice for an Irish beach', ({ Then }) => {
    Then('8°C is baltic, 11°C is bracing, 14°C is fresh, 17°C is mild and 20°C is warm', () => {
      expect([8, 11, 14, 17, 20].map((c) => seaTempBand(c).band)).toEqual([
        'baltic',
        'bracing',
        'fresh',
        'mild',
        'warm',
      ]);
    });
  });

  Scenario('Sky follows the available forecast', ({ Then }) => {
    Then(
      'cloud, fog, precipitation and thunderstorms have distinct skies and unknown codes have no label',
      () => {
        expect(
          [0, 2, 3, 45, 61, 85, 97, 4, undefined].map((code) => forecastWeather(code)?.sky)
        ).toEqual([
          'clear',
          'partial',
          'cloud',
          'fog',
          'rain',
          'snow',
          'storm',
          undefined,
          undefined,
        ]);
        expect(isThunderstorm(withCode(97))).toBe(true);
      }
    );
  });
  Scenario('Grey seal', ({ Then }) => {
    Then('the seal has a grey coat and a white glint in its eye by day and night', () => {
      for (const night of [true, false]) {
        const fills = coastArt('seal', night).map((path) => path.fill);
        expect(fills[0]).toBe('#667983');
        expect(fills.at(-1)).toBe('#ffffff');
      }
    });
  });
  Scenario('The weather veil is shared by web and native', ({ Then }) => {
    Then(
      'clear and partly cloudy skies have no veil, rain shares the overcast veil and night keeps its shape in a darker colour',
      () => {
        expect(skyVeil('clear', false)).toEqual([]);
        expect(skyVeil('partial', true)).toEqual([]);
        expect(skyVeil('rain', false)).toEqual(skyVeil('cloud', false));
        expect(skyVeil('snow', false)).toEqual(skyVeil('cloud', false));
        const day = skyVeil('storm', false);
        const night = skyVeil('storm', true);
        expect(night.map(({ offset, opacity }) => [offset, opacity])).toEqual(
          day.map(({ offset, opacity }) => [offset, opacity])
        );
        expect(new Set(night.map((stop) => stop.colour)).size).toBe(1);
        const nightVeil = night[0]?.colour;
        if (nightVeil === undefined) throw new Error('Night veil missing');
        for (const stop of [...day, ...skyVeil('cloud', false)])
          expect(luminance(nightVeil)).toBeLessThan(luminance(stop.colour));
        expect(luminance(cloudColour(true))).toBeLessThan(luminance(cloudColour(false)));
      }
    );
  });
  Scenario('The buoy marks the water', ({ Then }) => {
    Then('the buoy leaves a shadow, a ripple and a reflection, each partly see-through', () => {
      expect(BUOY_WATER).toHaveLength(3);
      for (const mark of BUOY_WATER) {
        expect(mark.opacity).toBeGreaterThan(0);
        expect(mark.opacity).toBeLessThan(1);
      }
    });
  });
});
