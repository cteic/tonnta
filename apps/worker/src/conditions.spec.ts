import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { describe, expect, it, vi } from 'vitest';

import {
  buildConditionsTimeline,
  DEFAULT_SPOT_ID,
  getSpot,
  isConditionsTimeline,
  isDaylightHour,
  sunTimes,
} from '@tonnta/data';
import type { ConditionsTimeline } from '@tonnta/data';
import type { HourlyConditions, Spot } from '@tonnta/types';

import type { ConditionsCache } from './conditions';
import { handleConditions } from './conditions';

const feature = await loadFeature('./conditions.feature');

const MIDNIGHT = Date.parse('2026-10-20T00:00:00Z');
const NOW = Date.parse('2026-10-20T09:20:00Z');
const HOUR_MS = 60 * 60 * 1000;
const FORECAST_HOURS = 7 * 24;

function launchSpot(): Spot {
  const spot = getSpot(DEFAULT_SPOT_ID);
  if (spot === undefined) throw new Error('launch spot missing');
  return spot;
}

/** Varied conditions across the day. */
function forecastHours(): HourlyConditions[] {
  return Array.from({ length: FORECAST_HOURS }, (_, index) => ({
    time: new Date(MIDNIGHT + index * HOUR_MS).toISOString().replace('.000Z', 'Z'),
    waveHeightM: 0.2 + (index % 10) * 0.1,
    wavePeriodS: 4 + (index % 5),
    waveDirectionDeg: 70,
    windSpeedKmh: 5 + (index % 8) * 5,
    windGustKmh: 10 + (index % 8) * 6,
    windDirectionDeg: (index * 37) % 360,
    windState: 'cross',
  }));
}

/** Open-Meteo payloads for the same hours, routed by URL as the real client calls them. */
function fakeOpenMeteo(calls: string[], wavePeriodS?: number): typeof fetch {
  const times = Array.from({ length: FORECAST_HOURS }, (_, index) =>
    new Date(MIDNIGHT + index * HOUR_MS).toISOString().slice(0, 16)
  );
  const pick = (fn: (index: number) => number) => times.map((_, index) => fn(index));
  return async (input) => {
    const url = String(input);
    calls.push(url);
    const hourly = url.includes('marine')
      ? {
          time: times,
          wave_height: pick((i) => 0.2 + (i % 10) * 0.1),
          wave_period: pick((i) => wavePeriodS ?? 4 + (i % 5)),
          wave_direction: pick(() => 70),
          sea_surface_temperature: pick(() => 13),
        }
      : {
          time: times,
          wind_speed_10m: pick((i) => 5 + (i % 8) * 5),
          wind_direction_10m: pick((i) => (i * 37) % 360),
          wind_gusts_10m: pick((i) => 10 + (i % 8) * 6),
        };
    return new Response(JSON.stringify({ hourly }), { status: 200 });
  };
}

function failingFetch(calls: string[]): typeof fetch {
  return async (input) => {
    calls.push(String(input));
    return new Response('upstream down', { status: 503 });
  };
}

function memoryCache(): ConditionsCache & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    async get(key) {
      return store.get(key) ?? null;
    },
    async put(key, value) {
      store.set(key, value);
    },
  };
}

const CURRENT_HOUR_KEY = 'conditions:v3:donabate:2026-10-20T09';

async function readTimeline(response: Response): Promise<ConditionsTimeline> {
  const body: unknown = await response.json();
  if (!isConditionsTimeline(body)) throw new Error('response is not a conditions timeline');
  return body;
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'The timeline starts at the current hour and covers a day',
    ({ Given, When, Then, And }) => {
      let hours: HourlyConditions[] = [];
      let timeline: ConditionsTimeline | undefined;

      Given('a seven-day forecast that began at midnight', () => {
        hours = forecastHours();
      });
      When('I build the timeline at 09:20', () => {
        timeline = buildConditionsTimeline(hours, launchSpot(), NOW);
      });
      Then('the first hour is 09:00', () => {
        expect(timeline?.hours[0]?.time).toBe('2026-10-20T09:00:00Z');
      });
      And('the timeline has 24 hours', () => {
        expect(timeline?.hours).toHaveLength(24);
      });
    }
  );

  Scenario('Every hour carries facts and no advice', ({ Given, When, Then, And }) => {
    let hours: HourlyConditions[] = [];
    let timeline: ConditionsTimeline | undefined;

    Given('a seven-day forecast that began at midnight', () => {
      hours = forecastHours();
    });
    When('I build the timeline at 09:20', () => {
      timeline = buildConditionsTimeline(hours, launchSpot(), NOW);
    });
    Then("each hour carries the forecast's own waves, wind and sea temperature", () => {
      const byTime = new Map(hours.map((hour) => [hour.time, hour]));
      expect(timeline?.schemaVersion).toBe(3);
      for (const entry of timeline?.hours ?? []) {
        const source = byTime.get(entry.time);
        if (source === undefined) throw new Error(`no source hour for ${entry.time}`);
        expect(entry).toMatchObject({
          waveHeightM: source.waveHeightM,
          wavePeriodS: source.wavePeriodS,
          waveDirectionDeg: source.waveDirectionDeg,
          windSpeedKmh: source.windSpeedKmh,
          windGustKmh: source.windGustKmh,
          windDirectionDeg: source.windDirectionDeg,
          windState: source.windState,
          daylight: isDaylightHour(source.time, launchSpot()),
        });
      }
    });
    And('no hour carries a verdict, reason or board', () => {
      const wire = JSON.stringify(timeline);
      for (const field of ['verdict', 'reason', 'board', 'swimVerdict', 'nextGoodWindow']) {
        expect(wire).not.toContain(`"${field}"`);
      }
    });
  });

  Scenario(
    'A cached timeline for the same hour is served without a forecast fetch',
    ({ Given, When, Then, And }) => {
      const cache = memoryCache();
      const calls: string[] = [];
      let cached: ConditionsTimeline | undefined;
      let response: Response | undefined;

      Given('a timeline cached for the current hour', () => {
        cached = buildConditionsTimeline(forecastHours(), launchSpot(), NOW);
        cache.store.set(CURRENT_HOUR_KEY, JSON.stringify(cached));
      });
      When('the widget asks for the conditions', async () => {
        response = await handleConditions(
          new URL('https://worker.test/conditions'),
          cache,
          NOW,
          fakeOpenMeteo(calls)
        );
      });
      Then('the response is the cached timeline', async () => {
        if (response === undefined) throw new Error('no response');
        expect(await readTimeline(response)).toEqual(cached);
      });
      And('no forecast was fetched', () => {
        expect(calls).toHaveLength(0);
      });
    }
  );

  Scenario(
    'A cache miss fetches the forecast and caches the result',
    ({ Given, When, Then, And }) => {
      let cache = memoryCache();
      const calls: string[] = [];
      let response: Response | undefined;

      Given('an empty cache', () => {
        cache = memoryCache();
      });
      When('the widget asks for the conditions', async () => {
        response = await handleConditions(
          new URL('https://worker.test/conditions'),
          cache,
          NOW,
          fakeOpenMeteo(calls)
        );
      });
      Then('the response has 24 hours', async () => {
        if (response === undefined) throw new Error('no response');
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('public, max-age=300');
        const timeline = await readTimeline(response);
        expect(timeline.hours).toHaveLength(24);
        expect(timeline.spot.id).toBe('donabate');
        expect(calls).toHaveLength(2);
      });
      And('the timeline is cached for the current hour', async () => {
        const later = await handleConditions(
          new URL('https://worker.test/conditions'),
          cache,
          NOW,
          failingFetch([])
        );
        expect(later.status).toBe(200);
        expect((await readTimeline(later)).hours).toHaveLength(24);
      });
    }
  );

  Scenario('An unknown spot is not found', ({ Given, When, Then }) => {
    let cache = memoryCache();
    let response: Response | undefined;

    Given('an empty cache', () => {
      cache = memoryCache();
    });
    When('the widget asks for the conditions at spot "atlantis"', async () => {
      response = await handleConditions(
        new URL('https://worker.test/conditions?spot=atlantis'),
        cache,
        NOW,
        fakeOpenMeteo([])
      );
    });
    Then('the response status is 404', () => {
      expect(response?.status).toBe(404);
    });
  });

  Scenario('A forecast failure is reported as a bad gateway', ({ Given, When, Then }) => {
    let cache = memoryCache();
    const calls: string[] = [];
    let response: Response | undefined;

    Given('an empty cache and a forecast that fails', () => {
      cache = memoryCache();
    });
    When('the widget asks for the conditions', async () => {
      response = await handleConditions(
        new URL('https://worker.test/conditions'),
        cache,
        NOW,
        failingFetch(calls)
      );
    });
    Then('the response status is 502', async () => {
      expect(response?.status).toBe(502);
      const retryCalls: string[] = [];
      const retry = await handleConditions(
        new URL('https://worker.test/conditions'),
        cache,
        NOW,
        fakeOpenMeteo(retryCalls)
      );
      expect(retry.status).toBe(200);
      expect(retryCalls).toHaveLength(2);
    });
  });
});

describe('conditions API v3', () => {
  it.each([
    'verdict:v2:donabate:2026-10-20T09',
    'verdict:v2:previous-engine:donabate:2026-10-20T09',
    'conditions:v3:donabate:2026-10-20T09',
  ])('never serves a v2 verdict payload cached at %s', async (key) => {
    const cache = memoryCache();
    const legacy = {
      schemaVersion: 2,
      spot: { id: 'donabate', name: 'Donabate' },
      generatedAt: new Date(NOW).toISOString(),
      hours: buildConditionsTimeline(forecastHours(), launchSpot(), NOW).hours.map((entry) => ({
        ...entry,
        verdict: 'go',
        board: 'longboard',
        reason: 'worth going down',
      })),
    };
    const oldValue = JSON.stringify(legacy);
    cache.store.set(key, oldValue);
    const calls: string[] = [];

    const response = await handleConditions(
      new URL('https://worker.test/conditions'),
      cache,
      NOW,
      fakeOpenMeteo(calls)
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain('"verdict"');
    expect(text).not.toContain('"board"');
    const timeline: unknown = JSON.parse(text);
    expect(isConditionsTimeline(timeline)).toBe(true);
    expect(calls).toHaveLength(2);
    const later = await handleConditions(
      new URL('https://worker.test/conditions'),
      cache,
      NOW,
      failingFetch([])
    );
    expect(later.status).toBe(200);
    expect(await readTimeline(later)).toEqual(timeline);
  });

  it('rejects a v3 payload that carries any advice field', () => {
    const timeline = buildConditionsTimeline(forecastHours(), launchSpot(), NOW);
    expect(isConditionsTimeline(timeline)).toBe(true);
    for (const field of [
      'verdict',
      'verdictLabel',
      'reason',
      'board',
      'swimReason',
      'swimRecommendationWithheld',
    ]) {
      expect(
        isConditionsTimeline({ ...timeline, hours: [{ ...timeline.hours[0], [field]: 'go' }] })
      ).toBe(false);
    }
    for (const field of [
      'swimVerdict',
      'nextGoodWindow',
      'verdict',
      'verdictLabel',
      'swimReason',
      'swimRecommendationWithheld',
    ]) {
      expect(isConditionsTimeline({ ...timeline, [field]: 'go' })).toBe(false);
    }
  });

  it('marks every partly lit or dark hour as not daylight', () => {
    const timeline = buildConditionsTimeline(forecastHours(), launchSpot(), NOW);
    expect(timeline.schemaVersion).toBe(3);
    for (const entry of timeline.hours) {
      expect(entry.daylight).toBe(isDaylightHour(entry.time, launchSpot()));
      expect(Date.parse(entry.validUntil)).toBe(Date.parse(entry.time) + HOUR_MS);
    }
    const { sunrise, sunset } = sunTimes(NOW, launchSpot().latitude, launchSpot().longitude);
    for (const boundary of [sunrise, sunset]) {
      if (boundary === undefined) throw new Error('missing sun boundary');
      const hour = new Date(Math.floor(boundary / HOUR_MS) * HOUR_MS).toISOString();
      const entries = buildConditionsTimeline(
        forecastHours(),
        launchSpot(),
        Date.parse(hour)
      ).hours;
      expect(entries[0]).toMatchObject({ daylight: false });
    }
  });

  it('does not substitute future or expired data for current coverage', async () => {
    expect(buildConditionsTimeline(forecastHours(), launchSpot(), MIDNIGHT - 1).hours).toEqual([]);
    expect(
      buildConditionsTimeline(forecastHours(), launchSpot(), MIDNIGHT + FORECAST_HOURS * HOUR_MS)
        .hours
    ).toEqual([]);
    const response = await handleConditions(
      new URL('https://worker.test/conditions'),
      memoryCache(),
      MIDNIGHT + FORECAST_HOURS * HOUR_MS,
      fakeOpenMeteo([])
    );
    expect(response.status).toBe(502);
  });

  it('rejects stale, legacy and inconsistent cached responses', async () => {
    for (const change of [
      { generatedAt: new Date(NOW - HOUR_MS).toISOString() },
      { schemaVersion: 1 },
      { spot: { id: 'wrong', name: 'Wrong' } },
      {
        hours: [
          {
            ...buildConditionsTimeline(forecastHours(), launchSpot(), NOW).hours[0],
            daylight: !isDaylightHour('2026-10-20T09:00:00Z', launchSpot()),
          },
        ],
      },
    ]) {
      const cache = memoryCache();
      cache.store.set(
        CURRENT_HOUR_KEY,
        JSON.stringify({
          ...buildConditionsTimeline(forecastHours(), launchSpot(), NOW),
          ...change,
        })
      );
      const calls: string[] = [];
      const response = await handleConditions(
        new URL('https://worker.test/conditions'),
        cache,
        NOW,
        fakeOpenMeteo(calls)
      );
      expect(response.status).toBe(200);
      expect(calls).toHaveLength(2);
    }
  });

  it('serves the same conservative night entry from cache across sunset', async () => {
    const spot = launchSpot();
    const { sunset } = sunTimes(NOW, spot.latitude, spot.longitude);
    if (sunset === undefined) throw new Error('missing sunset');
    const cache = memoryCache();
    const calls: string[] = [];
    const first = await readTimeline(
      await handleConditions(
        new URL('https://worker.test/conditions'),
        cache,
        sunset - 1000,
        fakeOpenMeteo(calls)
      )
    );
    const second = await readTimeline(
      await handleConditions(
        new URL('https://worker.test/conditions'),
        cache,
        sunset + 1000,
        fakeOpenMeteo(calls)
      )
    );
    expect(first.hours[0]).toMatchObject({ daylight: false });
    expect(second).toEqual(first);
    expect(calls).toHaveLength(2);
  });

  it('caps HTTP caching at the next forecast hour', async () => {
    const response = await handleConditions(
      new URL('https://worker.test/conditions'),
      memoryCache(),
      Date.parse('2026-10-20T09:59:59Z'),
      fakeOpenMeteo([])
    );
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=1');
  });

  it('drops expired hours and uses the completion clock after a slow live fetch', async () => {
    const spot = launchSpot();
    const { sunset } = sunTimes(NOW, spot.latitude, spot.longitude);
    if (sunset === undefined) throw new Error('missing sunset');
    const boundary = Math.floor(sunset / HOUR_MS) * HOUR_MS;
    let clock = boundary - 1000;
    const spy = vi.spyOn(Date, 'now').mockImplementation(() => clock);
    const upstream = fakeOpenMeteo([]);
    try {
      const response = await handleConditions(
        new URL('https://worker.test/conditions'),
        memoryCache(),
        undefined,
        async (input, init) => {
          clock = boundary + 1000;
          return upstream(input, init);
        }
      );
      const timeline = await readTimeline(response);
      expect(Date.parse(timeline.hours[0]?.time ?? '')).toBe(boundary);
      expect(timeline.hours[0]?.daylight).toBe(false);
      expect(response.headers.get('Cache-Control')).toBe('public, max-age=300');
    } finally {
      spy.mockRestore();
    }
  });

  it('fails closed if a slow cache read outlives freshness or current coverage', async () => {
    for (const delay of [HOUR_MS, 41 * 60_000]) {
      let clock = NOW;
      const cached = buildConditionsTimeline(forecastHours(), launchSpot(), NOW);
      if (delay < HOUR_MS) cached.hours = cached.hours.slice(0, 1);
      const spy = vi.spyOn(Date, 'now').mockImplementation(() => clock);
      try {
        const response = await handleConditions(new URL('https://worker.test/conditions'), {
          get: async () => {
            clock += delay;
            return JSON.stringify(cached);
          },
          put: async () => {},
        });
        expect(response.status).toBe(502);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
      } finally {
        spy.mockRestore();
      }
    }
  });

  it('keeps an explicitly injected clock fixed across async work', async () => {
    const response = await handleConditions(
      new URL('https://worker.test/conditions'),
      memoryCache(),
      NOW,
      fakeOpenMeteo([])
    );
    expect((await readTimeline(response)).hours[0]?.time).toBe('2026-10-20T09:00:00Z');
  });

  it('rejects nonfinite and negative cached measurements', () => {
    const timeline = buildConditionsTimeline(forecastHours(), launchSpot(), NOW);
    for (const field of ['waveHeightM', 'wavePeriodS', 'windSpeedKmh', 'windGustKmh']) {
      for (const value of [-1, NaN, Infinity, -Infinity]) {
        expect(
          isConditionsTimeline({ ...timeline, hours: [{ ...timeline.hours[0], [field]: value }] })
        ).toBe(false);
      }
    }
  });

  it('serves and caches a valid timeline when upstream hours arrive out of order', async () => {
    const shuffled: typeof fetch = async (input) => {
      const response = await fakeOpenMeteo([])(input);
      const payload: unknown = await response.json();
      if (typeof payload !== 'object' || payload === null || !('hourly' in payload))
        throw new Error('unexpected fixture');
      const hourly: unknown = payload.hourly;
      if (typeof hourly !== 'object' || hourly === null) throw new Error('unexpected fixture');
      const reversed = Object.fromEntries(
        Object.entries(hourly).map(([name, series]) => [
          name,
          Array.isArray(series) ? [...series].reverse() : series,
        ])
      );
      return new Response(JSON.stringify({ hourly: reversed }), { status: 200 });
    };
    const cache = memoryCache();

    const response = await handleConditions(
      new URL('https://worker.test/conditions'),
      cache,
      NOW,
      shuffled
    );
    expect(response.status).toBe(200);
    const timeline = await readTimeline(response);
    expect(timeline.hours[0]?.time).toBe('2026-10-20T09:00:00Z');
    expect(timeline.hours).toHaveLength(24);

    const later = await handleConditions(
      new URL('https://worker.test/conditions'),
      cache,
      NOW,
      failingFetch([])
    );
    expect(await readTimeline(later)).toEqual(timeline);
  });

  it('keeps one entry per hour when the forecast repeats an hour', () => {
    const hours = forecastHours();
    const repeated = hours[9];
    if (repeated === undefined) throw new Error('fixture too short');
    const timeline = buildConditionsTimeline([repeated, ...hours], launchSpot(), NOW);
    expect(timeline.hours.filter((hour) => hour.time === repeated.time)).toHaveLength(1);
    expect(isConditionsTimeline(timeline)).toBe(true);
  });
});
