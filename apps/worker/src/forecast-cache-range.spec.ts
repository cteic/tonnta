import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { isRecord } from '@tonnta/data';

import type { ConditionsCache } from './conditions';
import { handleForecast } from './forecast';

const feature = await loadFeature('./forecast-cache-range.feature');

const NOW = Date.parse('2026-12-09T12:20:00Z');
const URL_DONABATE = new URL('https://worker.test/forecast?spot=donabate');

const GOOD = {
  time: '2026-12-09T12:00:00Z',
  waveHeightM: 0.6,
  wavePeriodS: 7,
  waveDirectionDeg: 80,
  windSpeedKmh: 12,
  windGustKmh: 20,
  windDirectionDeg: 250,
  windState: 'offshore',
};
const BELOW_ZERO = { ...GOOD, time: '2026-12-09T13:00:00Z', waveHeightM: -2 };

/** A cache that answers every key with the same stored forecast. */
function cacheHolding(hours: unknown[]): ConditionsCache {
  const stored = JSON.stringify({
    spotId: 'donabate',
    generatedAt: new Date(NOW - 5 * 60_000).toISOString(),
    hours,
  });
  return {
    get: async () => stored,
    put: async () => undefined,
  };
}

function openMeteo(calls: string[]): typeof fetch {
  const time = ['2026-12-09T12:00', '2026-12-09T13:00'];
  return async (input) => {
    const url = String(input);
    calls.push(url);
    const hourly = url.includes('marine')
      ? {
          time,
          wave_height: [0.9, 0.9],
          wave_period: [6, 6],
          wave_direction: [200, 200],
          sea_surface_temperature: [10.4, 10.4],
        }
      : {
          time,
          wind_speed_10m: [12, 12],
          wind_direction_10m: [250, 250],
          wind_gusts_10m: [20, 20],
        };
    return new Response(JSON.stringify({ hourly }), { status: 200 });
  };
}

/** The raw hours of the answer, read without the parser under test. */
async function answeredHours(response: Response | undefined): Promise<unknown[]> {
  const body: unknown = await response?.json();
  return isRecord(body) && Array.isArray(body.hours) ? body.hours : [];
}

function waveHeights(hours: unknown[]): unknown[] {
  return hours.map((hour) => (isRecord(hour) ? hour.waveHeightM : undefined));
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'An out-of-range hour in the cache is left out of the answer',
    ({ Given, When, Then, And }) => {
      const calls: string[] = [];
      let cache: ConditionsCache | undefined;
      let response: Response | undefined;
      Given(
        "the cache holds Donabate's forecast with one good hour and one hour of -2 m waves",
        () => {
          cache = cacheHolding([GOOD, BELOW_ZERO]);
        }
      );
      When("the app asks for Donabate's forecast", async () => {
        if (cache === undefined) throw new Error('No cache');
        response = await handleForecast(URL_DONABATE, cache, NOW, openMeteo(calls));
      });
      Then('the answer carries only the good hour', async () => {
        expect(response?.status).toBe(200);
        expect(await answeredHours(response)).toEqual([GOOD]);
      });
      And('Open-Meteo is not asked', () => {
        expect(calls).toHaveLength(0);
      });
    }
  );

  Scenario(
    'A cached forecast with only out-of-range hours is fetched again',
    ({ Given, And, When, Then }) => {
      const calls: string[] = [];
      let cache: ConditionsCache | undefined;
      let fakeFetch: typeof fetch = fetch;
      let hours: unknown[] = [];
      Given("the cache holds Donabate's forecast with only an hour of -2 m waves", () => {
        cache = cacheHolding([BELOW_ZERO]);
      });
      And('Open-Meteo answers for Donabate', () => {
        fakeFetch = openMeteo(calls);
      });
      When("the app asks for Donabate's forecast", async () => {
        if (cache === undefined) throw new Error('No cache');
        const response = await handleForecast(URL_DONABATE, cache, NOW, fakeFetch);
        expect(response.status).toBe(200);
        hours = await answeredHours(response);
      });
      Then("the answer carries Open-Meteo's hours", () => {
        expect(calls).toHaveLength(2);
        expect(waveHeights(hours)).toEqual([0.9, 0.9]);
      });
      And('no hour in the answer has a wave height below zero', () => {
        expect(waveHeights(hours)).not.toContain(-2);
      });
    }
  );
});
