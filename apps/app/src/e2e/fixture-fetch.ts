import { fetchHourlyConditions, getSpot } from '@tonnta/data';

import { FORECAST_URL } from '../lib/conditions';
import buoy from './fixtures/erddap-buoy.json';
import tides from './fixtures/erddap-tides.json';
import forecast from './fixtures/open-meteo-forecast.json';
import marine from './fixtures/open-meteo-marine.json';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';
const WIND_URL = 'https://api.open-meteo.com/v1/forecast';
const ERDDAP_URL = 'https://erddap.marine.ie/erddap/tabledap/';

type Row = (string | number | null)[];

interface ErddapFixture {
  table: { columnNames: string[]; rows: Row[] };
}

interface HourlyFixture {
  hourly: { time: string[] };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function startOfUtcDay(now: number): number {
  return Math.floor(now / DAY_MS) * DAY_MS;
}

function shiftTime(value: string | number | null, deltaMs: number): string | number | null {
  if (typeof value !== 'string') return value;
  return new Date(Date.parse(value) + deltaMs).toISOString().replace('.000Z', 'Z');
}

function shiftRows(fixture: ErddapFixture, deltaMs: number): ErddapFixture {
  return {
    table: {
      ...fixture.table,
      rows: fixture.table.rows.map(([time, ...rest]) => [
        shiftTime(time ?? null, deltaMs),
        ...rest,
      ]),
    },
  };
}

function rowTime(fixture: ErddapFixture, pick: 'first' | 'last'): number {
  const row = pick === 'first' ? fixture.table.rows[0] : fixture.table.rows.at(-1);
  const time = row?.[0];
  return typeof time === 'string' ? Date.parse(time) : Number.NaN;
}

export function openMeteoFixture<T extends HourlyFixture>(fixture: T, now: number): T {
  const start = startOfUtcDay(now);
  return {
    ...fixture,
    hourly: {
      ...fixture.hourly,
      time: fixture.hourly.time.map((_, index) =>
        new Date(start + index * HOUR_MS).toISOString().slice(0, 16)
      ),
    },
  };
}

export function buoyFixture(now: number): ErddapFixture {
  const latest = Math.floor(now / HOUR_MS) * HOUR_MS - HOUR_MS;
  return shiftRows(buoy, latest - rowTime(buoy, 'last'));
}

/** Starts an hour from now, or with `past` five hours back, so a high or low water has gone by. */
export function tidesFixture(now: number, past = false): ErddapFixture {
  const first = Math.ceil((now + (past ? -5 : 1) * HOUR_MS) / 300_000) * 300_000;
  return shiftRows(tides, first - rowTime(tides, 'first'));
}

export async function fixtureResponse(url: string, now: number): Promise<Response | undefined> {
  if (url.startsWith(MARINE_URL)) return json(openMeteoFixture(marine, now));
  if (url.startsWith(WIND_URL)) return json(openMeteoFixture(forecast, now));
  if (url.startsWith(`${ERDDAP_URL}IWBNetwork.json`)) return json(buoyFixture(now));
  if (url.startsWith(`${ERDDAP_URL}IMI_TidePrediction_HighLow.json`)) {
    return json(tidesFixture(now, url.includes('time%3E=now-')));
  }
  if (url.startsWith(`${FORECAST_URL}?`)) {
    const spot = getSpot(new URL(url).searchParams.get('spot') ?? '');
    if (spot === undefined) return json({ error: 'unknown spot' }, 404);
    const hours = await fetchHourlyConditions(
      spot,
      async (input) => {
        const response = await fixtureResponse(urlOf(input), now);
        return response ?? json({ error: 'no fixture' }, 404);
      },
      { includeSwells: true }
    );
    return json({ spotId: spot.id, generatedAt: new Date(now).toISOString(), hours });
  }
  return undefined;
}

export function createFixtureFetch(
  next: typeof fetch,
  clock: () => number = Date.now
): typeof fetch {
  return async (input, init) => {
    const response = await fixtureResponse(urlOf(input), clock());
    return response ?? next(input, init);
  };
}

export function installFixtureFetch(): void {
  globalThis.fetch = createFixtureFetch(globalThis.fetch.bind(globalThis));
}
