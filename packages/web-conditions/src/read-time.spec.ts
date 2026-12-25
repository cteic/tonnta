import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchBuoyObservation,
  fetchHourlyConditions,
  fetchTideEvents,
  fetchWaterQualityAlert,
} from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';

import { loadSpotConditions } from './conditions';
import { recordReadTimes, responseReadAt } from './read-time';

vi.mock('@tonnta/data', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  fetchHourlyConditions: vi.fn(),
  fetchTideEvents: vi.fn(),
  fetchBuoyObservation: vi.fn(),
  fetchWaterQualityAlert: vi.fn(),
}));

const noon = Date.parse('2026-07-01T12:00:00Z');
const hour: HourlyConditions = {
  time: '2026-07-01T12:00:00Z',
  waveHeightM: 0.6,
  wavePeriodS: 6,
  waveDirectionDeg: 90,
  windSpeedKmh: 8,
  windGustKmh: 12,
  windDirectionDeg: 270,
  windState: 'offshore',
};

function answer(headers: Record<string, string>, status = 200): Response {
  return new Response('{}', { status, headers });
}

function sentAt(ms: number): Record<string, string> {
  return { date: new Date(ms).toUTCString() };
}

describe('The time an upstream answer was read', () => {
  it('is the Date header of the answer', () => {
    expect(responseReadAt(answer(sentAt(noon)))).toBe(noon);
  });

  it('goes back by the Age a shared cache reports', () => {
    expect(responseReadAt(answer({ ...sentAt(noon), age: '120' }))).toBe(noon - 120_000);
  });

  it('is unknown when the answer carries no usable Date', () => {
    expect(responseReadAt(answer({}))).toBeUndefined();
    expect(responseReadAt(answer({ date: 'not a date' }))).toBeUndefined();
  });
});

describe('The read time of a forecast built from several answers', () => {
  it('is the oldest answer, so a cached part is never dated by a newer one', async () => {
    const replies = [answer(sentAt(noon - 600_000)), answer(sentAt(noon - 60_000))];
    const reads = recordReadTimes(() => Promise.resolve(replies.shift() ?? answer({})));
    await reads.fetch('https://example.test/marine');
    await reads.fetch('https://example.test/wind');
    expect(reads.readAt(noon)).toBe(noon - 600_000);
  });

  it('is never later than now', async () => {
    const reads = recordReadTimes(() => Promise.resolve(answer(sentAt(noon + 5_000))));
    await reads.fetch('https://example.test/marine');
    expect(reads.readAt(noon)).toBe(noon);
  });

  it('is unknown when one answer has no time, and is not replaced with the clock', async () => {
    const replies = [answer(sentAt(noon - 60_000)), answer({})];
    const reads = recordReadTimes(() => Promise.resolve(replies.shift() ?? answer({})));
    await reads.fetch('https://example.test/marine');
    await reads.fetch('https://example.test/wind');
    expect(reads.readAt(noon)).toBeUndefined();
  });

  it('is unknown when nothing was read, and ignores a refused answer', async () => {
    const reads = recordReadTimes(() => Promise.resolve(answer({}, 400)));
    expect(reads.readAt(noon)).toBeUndefined();
    await reads.fetch('https://example.test/marine');
    expect(reads.readAt(noon)).toBeUndefined();
  });
});

describe('The conditions carry when the forecast was read', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(noon + 60_000);
    vi.clearAllMocks();
    vi.mocked(fetchTideEvents).mockResolvedValue([]);
    vi.mocked(fetchBuoyObservation).mockResolvedValue(undefined);
    vi.mocked(fetchWaterQualityAlert).mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function forecastReadThrough(reply: () => Response) {
    vi.stubGlobal('fetch', () => Promise.resolve(reply()));
    vi.mocked(fetchHourlyConditions).mockImplementation(async (_spot, fetchImpl = fetch) => {
      await fetchImpl('https://example.test/marine');
      await fetchImpl('https://example.test/wind');
      return [hour];
    });
  }

  it('keeps the time a cached forecast was first read, not the time the page was built', async () => {
    forecastReadThrough(() => answer(sentAt(noon - 840_000)));
    const value = await loadSpotConditions('donabate');
    expect(value.forecastReadAt).toBe(noon - 840_000);
    expect(value.loadedAt).toBe(noon + 60_000);
  });

  it('leaves the read time out when the source gave none', async () => {
    forecastReadThrough(() => answer({}));
    const value = await loadSpotConditions('donabate');
    expect(value.hours).toEqual([hour]);
    expect(value).not.toHaveProperty('forecastReadAt');
  });

  it('leaves the read time out when the forecast failed', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(sentAt(noon))));
    vi.mocked(fetchHourlyConditions).mockImplementation(async (_spot, fetchImpl = fetch) => {
      await fetchImpl('https://example.test/marine');
      throw new Error('forecast unavailable');
    });
    const value = await loadSpotConditions('donabate');
    expect(value).not.toHaveProperty('forecastReadAt');
  });
});
