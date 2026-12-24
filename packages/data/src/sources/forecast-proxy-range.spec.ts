import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { HourlyConditions } from '@tonnta/types';

import { getSpot } from '../spots';
import { parseForecastPayload, parseHourlyConditions } from './forecast-proxy';
import { fetchHourlyConditions } from './open-meteo';

const feature = await loadFeature('./forecast-proxy-range.feature');

const GOOD: HourlyConditions = {
  time: '2026-12-09T12:00:00Z',
  waveHeightM: 0.6,
  wavePeriodS: 7,
  waveDirectionDeg: 80,
  windSpeedKmh: 12,
  windGustKmh: 20,
  windDirectionDeg: 250,
  windState: 'offshore',
};

const SHORT_PERIOD: HourlyConditions = {
  ...GOOD,
  waveHeightM: 0.5,
  wavePeriodS: 3,
  waveDirectionDeg: 90,
  windSpeedKmh: 22,
  windGustKmh: 25,
  windDirectionDeg: 90,
  windState: 'onshore',
};

function payload(hours: unknown[]) {
  return { spotId: 'donabate', generatedAt: '2026-12-09T11:55:00Z', hours };
}

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  Scenario('An hour with out-of-range readings is dropped', ({ Given, Then }) => {
    let raw: unknown;
    Given(
      'a payload with one good hour and one hour of 2 m below zero at -5 s from 900 degrees in a -40 km/h wind',
      () => {
        const impossible = {
          ...GOOD,
          time: '2026-12-09T13:00:00Z',
          waveHeightM: -2,
          wavePeriodS: -5,
          waveDirectionDeg: 900,
          windSpeedKmh: -40,
        };
        raw = payload([GOOD, impossible]);
      }
    );
    Then('only the good hour is kept', () => {
      expect(parseForecastPayload(raw, 'donabate')?.hours).toEqual([GOOD]);
    });
  });

  ScenarioOutline('One impossible reading drops the hour', ({ Given, Then }, variables) => {
    let raw: unknown;
    Given('a worker hour whose <field> is <value>', () => {
      raw = { ...GOOD, [String(variables.field)]: Number(variables.value) };
    });
    Then('the hour is not read', () => {
      expect(parseHourlyConditions(raw)).toBeUndefined();
    });
  });

  Scenario('A payload with only out-of-range hours gives nothing', ({ Given, Then }) => {
    let raw: unknown;
    Given('a payload whose only hour has a wave height of -2 m', () => {
      raw = payload([{ ...GOOD, waveHeightM: -2 }]);
    });
    Then("reading it as Donabate's gives nothing", () => {
      expect(parseForecastPayload(raw, 'donabate')).toBeUndefined();
    });
  });

  Scenario('A 0.5 m sea at 3 s from the worker is kept as it is', ({ Given, Then }) => {
    let hour: HourlyConditions | undefined;
    Given('a worker hour of 0.5 m at 3 s', () => {
      hour = parseHourlyConditions(SHORT_PERIOD);
    });
    Then('the hour is read with 0.5 m and 3 s', () => {
      expect(hour).toEqual(SHORT_PERIOD);
    });
  });

  Scenario('A 0.5 m sea at 3 s from Open-Meteo is kept as it is', ({ Given, When, Then }) => {
    let fakeFetch: typeof fetch = fetch;
    let hours: HourlyConditions[] = [];
    Given('Open-Meteo answers with 0.5 m at 3 s for one hour', () => {
      const time = ['2026-12-09T12:00'];
      fakeFetch = async (input) => {
        const url = new URL(input instanceof Request ? input.url : input);
        const hourly =
          url.pathname === '/v1/marine'
            ? {
                time,
                wave_height: [0.5],
                wave_period: [3],
                wave_direction: [90],
                sea_surface_temperature: [null],
              }
            : {
                time,
                wind_speed_10m: [22],
                wind_direction_10m: [90],
                wind_gusts_10m: [25],
              };
        return Response.json({ hourly });
      };
    });
    When('the forecast is read from Open-Meteo', async () => {
      const spot = getSpot('donabate');
      if (spot === undefined) throw new Error('Donabate missing');
      hours = await fetchHourlyConditions(spot, fakeFetch);
    });
    Then('the hour is read with 0.5 m and 3 s', () => {
      expect(hours).toEqual([SHORT_PERIOD]);
    });
  });
});
