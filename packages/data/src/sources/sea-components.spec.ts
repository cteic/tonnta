import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { HourlyConditions, Spot } from '@tonnta/types';

import { getSpot } from '../spots';
import workerPayload from './__fixtures__/forecast-payload-components.json';
import wind from './__fixtures__/open-meteo-forecast-wind.json';
import complete from './__fixtures__/open-meteo-marine-components-complete.json';
import missing from './__fixtures__/open-meteo-marine-components-missing.json';
import partial from './__fixtures__/open-meteo-marine-components-partial.json';
import { fetchForecastFromWorker, parseForecastPayload } from './forecast-proxy';
import type { WorkerForecast } from './forecast-proxy';
import { fetchHourlyConditions } from './open-meteo';

const feature = await loadFeature('./sea-components.feature');

const COMPONENT_FIELD = /swell_wave|wind_wave/;

function donabate(): Spot {
  const spot = getSpot('donabate');
  if (spot === undefined) throw new Error('Donabate missing');
  return spot;
}

/** Open-Meteo's two endpoints. `marineFields` records the hourly fields of each marine request. */
function openMeteo(
  marine: unknown,
  marineFields: string[],
  refuseComponents = false
): typeof fetch {
  return async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.pathname !== '/v1/marine') return Response.json(wind);
    const fields = url.searchParams.get('hourly') ?? '';
    marineFields.push(fields);
    if (refuseComponents && COMPONENT_FIELD.test(fields)) {
      return Response.json({ error: true, reason: 'invalid String value' }, { status: 400 });
    }
    return Response.json(marine);
  };
}

function read(marine: unknown, marineFields: string[] = [], refuseComponents = false) {
  return fetchHourlyConditions(donabate(), openMeteo(marine, marineFields, refuseComponents), {
    includeSwells: true,
  });
}

function expectCombinedSea(hours: HourlyConditions[]): void {
  expect(hours.map((hour) => hour.time)).toEqual([
    '2026-12-09T12:00:00Z',
    '2026-12-09T13:00:00Z',
    '2026-12-09T14:00:00Z',
  ]);
  expect(hours.map((hour) => hour.waveHeightM)).toEqual([0.9, 1.0, 1.1]);
  expect(hours.map((hour) => hour.wavePeriodS)).toEqual([6.2, 6.4, 6.6]);
  expect(hours.map((hour) => hour.waveDirectionDeg)).toEqual([200, 205, 210]);
}

function workerAnswering(body: unknown): typeof fetch {
  return async () => Response.json(body);
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'A complete answer keeps every component beside the combined sea',
    ({ Given, When, Then, And }) => {
      let marine: unknown;
      let hours: HourlyConditions[] = [];
      Given(
        'Open-Meteo answers with primary swell, secondary swell and wind waves for every hour',
        () => {
          marine = complete;
        }
      );
      When('the forecast is read with components', async () => {
        hours = await read(marine);
      });
      Then('every hour keeps its combined wave height, period and direction', () => {
        expectCombinedSea(hours);
      });
      And('every hour has a primary swell, a secondary swell and wind waves of their own', () => {
        expect(hours.map((hour) => hour.primarySwell)).toEqual([
          { heightM: 0.6, periodS: 9.1, directionDeg: 230 },
          { heightM: 0.7, periodS: 9.3, directionDeg: 232 },
          { heightM: 0.8, periodS: 9.5, directionDeg: 234 },
        ]);
        expect(hours.map((hour) => hour.secondarySwell)).toEqual([
          { heightM: 0.2, periodS: 12, directionDeg: 280 },
          { heightM: 0.2, periodS: 12.2, directionDeg: 281 },
          { heightM: 0.3, periodS: 12.4, directionDeg: 282 },
        ]);
        expect(hours.map((hour) => hour.windWaves)).toEqual([
          { heightM: 0.5, periodS: 3.1, directionDeg: 190 },
          { heightM: 0.5, periodS: 3.2, directionDeg: 195 },
          { heightM: 0.6, periodS: 3.3, directionDeg: 200 },
        ]);
      });
    }
  );

  Scenario(
    'A partial answer keeps only the values the provider sent',
    ({ Given, When, Then, And }) => {
      let marine: unknown;
      let hours: HourlyConditions[] = [];
      Given('Open-Meteo answers with gaps in the components and no wind-wave period', () => {
        marine = partial;
      });
      When('the forecast is read with components', async () => {
        hours = await read(marine);
      });
      Then('every hour keeps its combined wave height, period and direction', () => {
        expectCombinedSea(hours);
      });
      And('each component holds only the values that were sent', () => {
        expect(hours.map((hour) => hour.primarySwell)).toEqual([
          { heightM: 0.6, periodS: 9.1, directionDeg: 230 },
          undefined,
          { heightM: 0.8, directionDeg: 234 },
        ]);
        expect(hours.map((hour) => hour.secondarySwell)).toEqual([
          undefined,
          undefined,
          { heightM: 0 },
        ]);
      });
      And('no wind-wave period is made up', () => {
        expect(hours.map((hour) => hour.windWaves)).toEqual([
          { heightM: 0.5, directionDeg: 190 },
          { heightM: 0.5 },
          { heightM: 0.6, directionDeg: 200 },
        ]);
      });
    }
  );

  Scenario(
    'An answer without components gives the combined sea alone',
    ({ Given, When, Then, And }) => {
      let marine: unknown;
      let hours: HourlyConditions[] = [];
      Given('Open-Meteo answers with the combined sea only', () => {
        marine = missing;
      });
      When('the forecast is read with components', async () => {
        hours = await read(marine);
      });
      Then('every hour keeps its combined wave height, period and direction', () => {
        expectCombinedSea(hours);
      });
      And('no hour has a primary swell, a secondary swell or wind waves', () => {
        for (const hour of hours) {
          expect(hour).not.toHaveProperty('primarySwell');
          expect(hour).not.toHaveProperty('secondarySwell');
          expect(hour).not.toHaveProperty('windWaves');
        }
      });
    }
  );

  Scenario(
    'A provider that refuses the components is asked once more without them',
    ({ Given, When, Then, And }) => {
      const marineFields: string[] = [];
      let hours: HourlyConditions[] = [];
      let refuse = false;
      Given('Open-Meteo refuses the component fields', () => {
        refuse = true;
      });
      When('the forecast is read with components', async () => {
        hours = await read(missing, marineFields, refuse);
      });
      Then('every hour keeps its combined wave height, period and direction', () => {
        expectCombinedSea(hours);
      });
      And(
        "Open-Meteo's marine forecast was asked twice, the second time without components",
        () => {
          expect(marineFields).toHaveLength(2);
          expect(marineFields[0]).toContain('wind_wave_height');
          expect(marineFields[1]).not.toMatch(COMPONENT_FIELD);
        }
      );
    }
  );

  Scenario(
    'A worker answer read ten minutes ago carries its components and its read time',
    ({ Given, When, Then, And }) => {
      let fakeFetch: typeof fetch = fetch;
      let forecast: WorkerForecast | undefined;
      Given("the worker's answer was read from Open-Meteo at 11:55", () => {
        fakeFetch = workerAnswering(workerPayload);
      });
      When('the app fetches it at 12:05', async () => {
        forecast = await fetchForecastFromWorker(
          donabate(),
          'https://worker.test/forecast',
          fakeFetch,
          undefined,
          Date.parse('2026-12-09T12:05:00Z')
        );
      });
      Then('the hour has its primary swell, secondary swell and wind waves', () => {
        expect(forecast?.hours).toEqual(workerPayload.hours);
        expect(forecast?.hours[0]?.windWaves).toEqual({
          heightM: 0.5,
          periodS: 3.1,
          directionDeg: 190,
        });
      });
      And('the forecast is marked as read at 11:55, not 12:05', () => {
        expect(forecast?.readAt).toBe(Date.parse('2026-12-09T11:55:00Z'));
      });
    }
  );

  Scenario('A stale worker answer is refused', ({ Given, When, Then }) => {
    let fakeFetch: typeof fetch = fetch;
    let pending: Promise<WorkerForecast> | undefined;
    Given("the worker's answer was read from Open-Meteo at 11:55", () => {
      fakeFetch = workerAnswering(workerPayload);
    });
    When('the app fetches it at 13:10', () => {
      pending = fetchForecastFromWorker(
        donabate(),
        'https://worker.test/forecast',
        fakeFetch,
        undefined,
        Date.parse('2026-12-09T13:10:00Z')
      );
      pending.catch(() => undefined);
    });
    Then(
      'fetching the forecast from the worker throws "Forecast proxy: stale payload"',
      async () => {
        await expect(pending).rejects.toThrow('Forecast proxy: stale payload');
      }
    );
  });

  Scenario('A worker answer with no real read time is refused', ({ Given, Then }) => {
    let raw: unknown;
    Given('the worker\'s answer says it was read at "yesterday"', () => {
      raw = { ...workerPayload, generatedAt: 'yesterday' };
    });
    Then('reading it gives nothing', () => {
      expect(parseForecastPayload(raw, 'donabate')).toBeUndefined();
    });
  });
});
