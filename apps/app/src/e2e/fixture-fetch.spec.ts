import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  currentHourOf,
  fetchBuoyObservation,
  fetchForecastFromWorker,
  fetchHourlyConditions,
  fetchTideEvents,
  getSpot,
} from '@tonnta/data';
import type { Spot } from '@tonnta/types';

import { FORECAST_URL } from '../lib/conditions';
import { createFixtureFetch, installFixtureFetch } from './fixture-fetch';

const NOW = Date.parse('2027-03-04T15:20:00Z');

function donabate(): Spot {
  const spot = getSpot('donabate');
  if (spot === undefined) throw new Error('Donabate is missing');
  return spot;
}

function offline(): typeof fetch {
  return vi.fn<typeof fetch>(() => Promise.reject(new Error('network used')));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

describe('createFixtureFetch', () => {
  const fixtureFetch = createFixtureFetch(offline(), () => NOW);

  it('serves seven days of Open-Meteo hours from today, so the hour in progress has a forecast', async () => {
    const hours = await fetchHourlyConditions(donabate(), fixtureFetch);

    expect(hours.length).toBeGreaterThan(160);
    expect(hours[0]?.time).toBe('2027-03-04T00:00:00Z');
    expect(currentHourOf(hours, NOW)?.time).toBe('2027-03-04T15:00:00Z');
  });

  it('serves the worker forecast for the requested spot', async () => {
    const { hours, readAt } = await fetchForecastFromWorker(
      donabate(),
      FORECAST_URL,
      fixtureFetch,
      undefined,
      NOW
    );

    expect(readAt).toBe(NOW);
    expect(currentHourOf(hours, NOW)?.time).toBe('2027-03-04T15:00:00Z');
  });

  it('answers a worker forecast for an unknown spot with a 404', async () => {
    const response = await fixtureFetch(`${FORECAST_URL}?spot=nowhere`);

    expect(response.status).toBe(404);
  });

  it('serves a buoy reading from the previous hour', async () => {
    const observation = await fetchBuoyObservation('M2', fixtureFetch);

    expect(observation?.time).toBe('2027-03-04T14:00:00Z');
    expect(observation?.waveHeightM).toBeTypeOf('number');
  });

  it('serves upcoming high and low tides', async () => {
    const tides = await fetchTideEvents('Skerries', 3, fixtureFetch);

    expect(tides.length).toBeGreaterThan(6);
    expect(Date.parse(tides[0]?.time ?? '')).toBeGreaterThan(NOW);
    expect(tides.map((tide) => tide.kind)).toContain('high');
  });

  it('starts before now when past tides are asked for', async () => {
    const tides = await fetchTideEvents('Skerries', 7, fixtureFetch, 13);

    expect(Date.parse(tides[0]?.time ?? '')).toBeLessThan(NOW);
    expect(Date.parse(tides[1]?.time ?? '')).toBeGreaterThan(NOW);
  });

  it('sends every other request to the real fetch unchanged', async () => {
    const real = vi.fn<typeof fetch>(() => Promise.resolve(new Response('ok')));
    const init = { method: 'POST', body: '{}' };

    const response = await createFixtureFetch(real, () => NOW)('https://example.test/i', init);

    expect(await response.text()).toBe('ok');
    expect(real).toHaveBeenCalledWith('https://example.test/i', init);
  });
});

describe('installFixtureFetch', () => {
  const original = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = original;
  });

  it('answers forecast requests made through the global fetch from fixtures', async () => {
    globalThis.fetch = offline();
    installFixtureFetch();

    const hours = await fetchHourlyConditions(donabate());

    expect(hours.length).toBeGreaterThan(160);
  });
});

describe('EAS build profiles', () => {
  it('is never set by an EAS build profile', () => {
    const path = fileURLToPath(new URL('../../eas.json', import.meta.url));
    const config: unknown = JSON.parse(readFileSync(path, 'utf8'));
    const profiles = isRecord(config) && isRecord(config.build) ? config.build : {};

    for (const profile of Object.values(profiles)) {
      const env = isRecord(profile) && isRecord(profile.env) ? profile.env : {};
      expect(env).not.toHaveProperty('EXPO_PUBLIC_E2E');
    }
  });
});
