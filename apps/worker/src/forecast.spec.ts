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

/** Open-Meteo with every component, or one that answers 400 when asked for them. */
function fakeOpenMeteoComponents(calls: string[], refuse: boolean): typeof fetch {
  const times = Array.from({ length: HOURS }, (_, i) =>
    new Date(MIDNIGHT + i * 3_600_000).toISOString().slice(0, 16)
  );
  const each = (value: number) => times.map(() => value);
  const combined = {
    time: times,
    wave_height: each(0.9),
    wave_period: each(6),
    wave_direction: each(200),
    sea_surface_temperature: each(10.4),
  };
  return async (input) => {
    const url = String(input);
    calls.push(url);
    if (!url.includes('marine')) {
      const hourly = {
        time: times,
        wind_speed_10m: each(12),
        wind_direction_10m: each(250),
        wind_gusts_10m: each(20),
      };
      return new Response(JSON.stringify({ hourly }), { status: 200 });
    }
    const asksForComponents = url.includes('wind_wave_height');
    if (refuse && asksForComponents) return new Response('{"error":true}', { status: 400 });
    const hourly = asksForComponents
      ? {
          ...combined,
          swell_wave_height: each(0.6),
          swell_wave_period: each(9),
          swell_wave_direction: each(230),
          secondary_swell_wave_height: each(0.2),
          secondary_swell_wave_period: each(12),
          secondary_swell_wave_direction: each(280),
          wind_wave_height: each(0.5),
          wind_wave_period: each(3),
          wind_wave_direction: each(190),
        }
      : combined;
    return new Response(JSON.stringify({ hourly }), { status: 200 });
  };
}

const TWENTY_MINUTES_MS = 20 * 60_000;

/** A cache that never drops anything, holding an answer read 20 minutes before NOW. */
async function cacheWithOldAnswer(): Promise<ConditionsCache> {
  const cache = memoryCache();
  const seeded = await handleForecast(
    forecastUrl('donabate'),
    cache,
    NOW - TWENTY_MINUTES_MS,
    fakeOpenMeteo([])
  );
  expect(seeded.status).toBe(200);
  return cache;
}

function marineCalls(calls: string[]): string[] {
  return calls.filter((url) => url.includes('marine'));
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
  Scenario('An answer older than 15 minutes is fetched again', ({ Given, And, When, Then }) => {
    const calls: string[] = [];
    let cache = memoryCache();
    let fakeFetch: typeof fetch = fetch;
    let response: Response | undefined;
    Given('Open-Meteo answers for Donabate', () => {
      fakeFetch = fakeOpenMeteo(calls);
    });
    And('the cache still holds an answer read 20 minutes ago', async () => {
      cache = await cacheWithOldAnswer();
    });
    When("the app asks for Donabate's forecast", async () => {
      response = await handleForecast(forecastUrl('donabate'), cache, NOW, fakeFetch);
    });
    Then('Open-Meteo is asked again', () => {
      expect(calls).toHaveLength(2);
    });
    And('the answer says when it was read', async () => {
      const payload = parseForecastPayload(await response?.json(), 'donabate');
      expect(payload?.generatedAt).toBe(new Date(NOW).toISOString());
    });
  });

  Scenario('An old answer is not served when Open-Meteo is down', ({ Given, And, When, Then }) => {
    const calls: string[] = [];
    let cache = memoryCache();
    let fakeFetch: typeof fetch = fetch;
    let response: Response | undefined;
    Given('the cache still holds an answer read 20 minutes ago', async () => {
      cache = await cacheWithOldAnswer();
    });
    And('Open-Meteo is down', () => {
      fakeFetch = async (input) => {
        calls.push(String(input));
        return new Response('down', { status: 503 });
      };
    });
    When("the app asks for Donabate's forecast", async () => {
      response = await handleForecast(forecastUrl('donabate'), cache, NOW, fakeFetch);
    });
    Then('the worker answers 502 with no-store', () => {
      expect(response?.status).toBe(502);
      expect(response?.headers.get('Cache-Control')).toBe('no-store');
    });
    And('Open-Meteo was asked once for waves and once for wind', () => {
      expect(calls).toHaveLength(2);
      expect(marineCalls(calls)).toHaveLength(1);
    });
  });

  Scenario('Swell and wind waves pass through the cache', ({ Given, When, Then, And }) => {
    const calls: string[] = [];
    const cache = memoryCache();
    let fakeFetch: typeof fetch = fetch;
    const responses: Response[] = [];
    Given('Open-Meteo answers for Donabate with swell and wind waves', () => {
      fakeFetch = fakeOpenMeteoComponents(calls, false);
    });
    When("the app asks for Donabate's forecast twice in the same hour", async () => {
      responses.push(await handleForecast(forecastUrl('donabate'), cache, NOW, fakeFetch));
      responses.push(
        await handleForecast(forecastUrl('donabate'), cache, NOW + 10 * 60_000, fakeFetch)
      );
    });
    Then(
      'both answers carry the primary swell, the secondary swell and the wind waves',
      async () => {
        for (const response of responses) {
          const payload = parseForecastPayload(await response.json(), 'donabate');
          expect(payload?.generatedAt).toBe(new Date(NOW).toISOString());
          expect(payload?.hours[0]?.waveHeightM).toBe(0.9);
          expect(payload?.hours[0]?.primarySwell).toEqual({
            heightM: 0.6,
            periodS: 9,
            directionDeg: 230,
          });
          expect(payload?.hours[0]?.secondarySwell).toEqual({
            heightM: 0.2,
            periodS: 12,
            directionDeg: 280,
          });
          expect(payload?.hours[0]?.windWaves).toEqual({
            heightM: 0.5,
            periodS: 3,
            directionDeg: 190,
          });
        }
      }
    );
    And('Open-Meteo is asked only once', () => {
      expect(calls).toHaveLength(2);
    });
  });

  Scenario(
    'Open-Meteo refusing the components costs one more request',
    ({ Given, When, Then, And }) => {
      const calls: string[] = [];
      const cache = memoryCache();
      let fakeFetch: typeof fetch = fetch;
      const responses: Response[] = [];
      Given('Open-Meteo refuses swell and wind waves for Donabate', () => {
        fakeFetch = fakeOpenMeteoComponents(calls, true);
      });
      When("the app asks for Donabate's forecast twice in the same hour", async () => {
        responses.push(await handleForecast(forecastUrl('donabate'), cache, NOW, fakeFetch));
        responses.push(
          await handleForecast(forecastUrl('donabate'), cache, NOW + 10 * 60_000, fakeFetch)
        );
      });
      Then("both answers carry Donabate's hours with no components", async () => {
        for (const response of responses) {
          expect(response.status).toBe(200);
          const payload = parseForecastPayload(await response.json(), 'donabate');
          expect(payload?.hours).toHaveLength(HOURS);
          expect(payload?.hours[0]).not.toHaveProperty('primarySwell');
          expect(payload?.hours[0]).not.toHaveProperty('secondarySwell');
          expect(payload?.hours[0]).not.toHaveProperty('windWaves');
        }
      });
      And('Open-Meteo was asked twice for waves and once for wind', () => {
        expect(calls).toHaveLength(3);
        expect(marineCalls(calls)).toHaveLength(2);
      });
    }
  );
});
