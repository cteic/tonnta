import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { parseForecastPayload } from '@tonnta/data';

import type { ConditionsCache } from './conditions';
import { handleForecast } from './forecast';

const feature = await loadFeature('./forecast.feature');

const NOW = Date.parse('2026-12-09T12:20:00Z');
const MIDNIGHT = Date.parse('2026-12-09T00:00:00Z');
const HOURS = 48;

function memoryCache(): ConditionsCache {
  const store = new Map<string, string>();
  return {
    get: async (key) => store.get(key) ?? null,
    put: async (key, value) => {
      store.set(key, value);
    },
  };
}

/** Open-Meteo's marine and forecast endpoints, routed by URL as the real client calls them. */
function fakeOpenMeteo(calls: string[]): typeof fetch {
  const times = Array.from({ length: HOURS }, (_, i) =>
    new Date(MIDNIGHT + i * 3_600_000).toISOString().slice(0, 16)
  );
  const each = (value: number) => times.map(() => value);
  return async (input) => {
    const url = String(input);
    calls.push(url);
    const hourly = url.includes('marine')
      ? {
          time: times,
          wave_height: each(0.6),
          wave_period: each(7),
          wave_direction: each(80),
          sea_surface_temperature: each(10.4),
        }
      : {
          time: times,
          wind_speed_10m: each(12),
          wind_direction_10m: each(250),
          wind_gusts_10m: each(20),
        };
    return new Response(JSON.stringify({ hourly }), { status: 200 });
  };
}

function forecastUrl(spot: string): URL {
  return new URL(`https://worker.test/forecast?spot=${spot}`);
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'The first request fetches Open-Meteo and the next is served from the cache',
    ({ Given, When, Then, And }) => {
      const calls: string[] = [];
      const cache = memoryCache();
      let fakeFetch: typeof fetch = fetch;
      const responses: Response[] = [];
      Given('Open-Meteo answers for Donabate', () => {
        fakeFetch = fakeOpenMeteo(calls);
      });
      When("the app asks for Donabate's forecast twice in the same hour", async () => {
        responses.push(await handleForecast(forecastUrl('donabate'), cache, NOW, fakeFetch));
        responses.push(
          await handleForecast(forecastUrl('donabate'), cache, NOW + 10 * 60_000, fakeFetch)
        );
      });
      Then("both answers carry Donabate's hours", async () => {
        for (const response of responses) {
          expect(response.status).toBe(200);
          const payload = parseForecastPayload(await response.json(), 'donabate');
          expect(payload?.hours).toHaveLength(HOURS);
          expect(payload?.hours[0]?.seaTempC).toBe(10.4);
        }
      });
      And('Open-Meteo is asked only once', () => {
        // One marine call and one forecast call, both for the first request.
        expect(calls).toHaveLength(2);
      });
      And('the answer may be reused for 5 minutes', () => {
        expect(responses[0]?.headers.get('Cache-Control')).toBe('public, max-age=300');
      });
    }
  );

  Scenario('An unknown spot is not found', ({ When, Then }) => {
    let response: Response | undefined;
    When('the app asks for the forecast of spot "atlantis"', async () => {
      response = await handleForecast(forecastUrl('atlantis'), memoryCache(), NOW);
    });
    Then('the worker answers 404', () => {
      expect(response?.status).toBe(404);
    });
  });

  Scenario('Open-Meteo being down is a 502 that nobody caches', ({ Given, When, Then }) => {
    let fakeFetch: typeof fetch = fetch;
    let response: Response | undefined;
    Given('Open-Meteo is down', () => {
      fakeFetch = async () => new Response('down', { status: 503 });
    });
    When("the app asks for Donabate's forecast", async () => {
      response = await handleForecast(forecastUrl('donabate'), memoryCache(), NOW, fakeFetch);
    });
    Then('the worker answers 502 with no-store', () => {
      expect(response?.status).toBe(502);
      expect(response?.headers.get('Cache-Control')).toBe('no-store');
    });
  });
});
