import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import type { HourlyConditions, Spot } from '@tonnta/types';

import { getSpot } from '../spots';
import {
  fetchForecastFromWorker,
  FORECAST_PROXY_TIMEOUT_MS,
  parseForecastPayload,
} from './forecast-proxy';
import type { WorkerForecast } from './forecast-proxy';

const feature = await loadFeature('./forecast-proxy.feature');

const URL = 'https://worker.test/forecast';

function donabate(): Spot {
  const spot = getSpot('donabate');
  if (spot === undefined) throw new Error('Donabate missing');
  return spot;
}

const GOOD: HourlyConditions = {
  time: '2026-12-09T12:00:00Z',
  waveHeightM: 0.6,
  wavePeriodS: 7,
  waveDirectionDeg: 80,
  windSpeedKmh: 12,
  windGustKmh: 20,
  windDirectionDeg: 250,
  windState: 'offshore',
  seaTempC: 10.4,
};

function payload(spotId: string, hours: unknown[]) {
  return { spotId, generatedAt: '2026-12-09T11:55:00Z', hours };
}

describeFeature(feature, ({ Scenario, AfterEachScenario }) => {
  AfterEachScenario(() => {
    vi.useRealTimers();
  });

  Scenario("A well-formed payload gives the spot's hours", ({ Given, When, Then, And }) => {
    const calls: string[] = [];
    let fakeFetch: typeof fetch = fetch;
    let hours: HourlyConditions[] = [];
    Given('the worker answers with two good hours for Donabate', () => {
      const second = { ...GOOD, time: '2026-12-09T13:00:00Z' };
      fakeFetch = async (input) => {
        calls.push(String(input));
        return new Response(JSON.stringify(payload('donabate', [GOOD, second])), { status: 200 });
      };
    });
    When("the app fetches Donabate's forecast from the worker", async () => {
      const forecast = await fetchForecastFromWorker(
        donabate(),
        URL,
        fakeFetch,
        undefined,
        Date.parse('2026-12-09T12:00:00Z')
      );
      hours = forecast.hours;
    });
    Then('it asks the worker for spot "donabate"', () => {
      expect(calls).toEqual([`${URL}?spot=donabate`]);
    });
    And('it gets both hours, sea temperature included', () => {
      expect(hours).toHaveLength(2);
      expect(hours[0]).toEqual(GOOD);
    });
  });

  Scenario('Malformed hours are dropped, not trusted', ({ Given, Then }) => {
    let raw: unknown;
    Given('a payload with one good hour and one hour missing its wave height', () => {
      const broken: Record<string, unknown> = { ...GOOD };
      delete broken.waveHeightM;
      raw = payload('donabate', [GOOD, broken]);
    });
    Then('only the good hour is kept', () => {
      expect(parseForecastPayload(raw, 'donabate')?.hours).toEqual([GOOD]);
    });
  });

  Scenario('Hours without a real UTC time are dropped', ({ Given, Then }) => {
    let raw: unknown;
    Given(
      'a payload with one good hour and hours timed "not-a-date", "2026-02-30T12:00:00Z" and "2026-12-09T12:00:00"',
      () => {
        const badTimes = ['not-a-date', '2026-02-30T12:00:00Z', '2026-12-09T12:00:00'];
        raw = payload('donabate', [GOOD, ...badTimes.map((time) => ({ ...GOOD, time }))]);
      }
    );
    Then('only the correctly timed hour is kept', () => {
      expect(parseForecastPayload(raw, 'donabate')?.hours).toEqual([GOOD]);
    });
  });

  Scenario('A payload for another spot is refused', ({ Given, Then }) => {
    let raw: unknown;
    Given('a payload for Lahinch', () => {
      raw = payload('lahinch', [GOOD]);
    });
    Then("reading it as Donabate's gives nothing", () => {
      expect(parseForecastPayload(raw, 'donabate')).toBeUndefined();
    });
  });

  Scenario('A worker error throws so the app can fall back', ({ Given, Then }) => {
    let fakeFetch: typeof fetch = fetch;
    Given('the worker answers with HTTP 502', () => {
      fakeFetch = async () => new Response('{"error":"forecast unavailable"}', { status: 502 });
    });
    Then('fetching the forecast from the worker throws "Forecast proxy: HTTP 502"', async () => {
      await expect(fetchForecastFromWorker(donabate(), URL, fakeFetch)).rejects.toThrow(
        'Forecast proxy: HTTP 502'
      );
    });
  });

  Scenario('A worker that never answers is abandoned', ({ Given, When, Then }) => {
    let pending: Promise<WorkerForecast> | undefined;
    Given('the worker never answers', () => {
      vi.useFakeTimers();
      const hanging: typeof fetch = (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new Error('aborted'));
          });
        });
      pending = fetchForecastFromWorker(donabate(), URL, hanging);
      pending.catch(() => undefined);
    });
    When('10 seconds pass', async () => {
      await vi.advanceTimersByTimeAsync(FORECAST_PROXY_TIMEOUT_MS);
    });
    Then('fetching the forecast from the worker throws', async () => {
      await expect(pending).rejects.toThrow();
    });
  });
});
