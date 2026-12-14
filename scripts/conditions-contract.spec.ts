import { describe, expect, it } from 'vitest';

import {
  currentEntry,
  fetchConditionsTimeline,
  toAndroidSnapshot,
  toTimelineEntries,
} from '../apps/app/src/widgets/conditions-timeline';
import { handleConditions } from '../apps/worker/src/conditions';
import {
  buildConditionsTimeline,
  isConditionsTimeline,
} from '../packages/data/src/conditions-timeline';
import { getSpot } from '../packages/data/src/spots';
import type { HourlyConditions } from '../packages/types/src';

const launchSpot = getSpot('donabate');
if (launchSpot === undefined) throw new Error('Donabate missing');
const spot = launchSpot;
const HOUR = 3_600_000;
const START = Date.parse('2026-12-21T12:00:00Z');
const hours: HourlyConditions[] = Array.from({ length: 24 }, (_, i) => ({
  time: new Date(START + i * HOUR).toISOString(),
  waveHeightM: 0.6,
  wavePeriodS: 5,
  waveDirectionDeg: 90,
  windSpeedKmh: 12,
  windGustKmh: 16,
  windDirectionDeg: 250,
  windState: 'offshore',
}));

const ADVICE = /"(verdict|reason|board|swimVerdict|nextGoodWindow)"/;

function wireAt(now: number, sourceHours = hours) {
  const text = JSON.stringify(buildConditionsTimeline(sourceHours, spot, now));
  expect(text).not.toMatch(ADVICE);
  const wire: unknown = JSON.parse(text);
  if (!isConditionsTimeline(wire)) throw new Error('Producer output rejected by v3 decoder');
  return wire;
}

describe('Worker-to-widget v3 wire contract', () => {
  it('shows the producer output on the widget as waves and wind, then expires it', () => {
    const wire = wireAt(START);
    const entries = toTimelineEntries(wire, START);
    const props = currentEntry(entries, START)?.props;
    expect(props?.waves).toBe('0.6m @ 5s');
    expect(props?.wind).toBe('12km/h WSW offshore · gusts 16km/h');
    expect(JSON.stringify(entries)).not.toMatch(/\b(GO|MAYBE|FLAT)\b|Longboard|Foamie/);
    expect(currentEntry(entries, START + HOUR)?.props.status).toBe('unavailable');
    expect(toAndroidSnapshot(wire, START + HOUR).status).toBe('unavailable');
  });

  it('shows darkness on the widget as a label over the same facts', () => {
    const now = START + 5 * HOUR;
    const props = currentEntry(toTimelineEntries(wireAt(now), now), now)?.props;
    expect(props?.status).toBe('dark');
    expect(props?.waves).toBe('0.6m @ 5s');
  });

  it('round-trips the actual v3 producer output as facts with a terminal expiry', () => {
    const wire = wireAt(START);
    expect(wire.schemaVersion).toBe(3);
    expect(wire.hours[0]).toEqual({
      time: hours[0]?.time,
      validUntil: new Date(START + HOUR).toISOString(),
      daylight: true,
      waveHeightM: 0.6,
      wavePeriodS: 5,
      waveDirectionDeg: 90,
      windSpeedKmh: 12,
      windGustKmh: 16,
      windDirectionDeg: 250,
      windState: 'offshore',
    });
  });

  it('carries short-period sea as its numbers, with no advice', () => {
    const wire = wireAt(
      START,
      hours.map((hour) => ({ ...hour, wavePeriodS: 3 }))
    );
    expect(wire.hours[0]?.wavePeriodS).toBe(3);
  });

  it('round-trips darkness as a daylight fact', () => {
    const wire = wireAt(START + 5 * HOUR);
    expect(wire.hours[0]?.daylight).toBe(false);
  });
});

// Synthetic upstream fixtures, not retained observations or calibrated beach truth.
// Exercise the real adapter and HTTP handler rather than constructing timelines.
function upstreamFixture(start = START) {
  const time = Array.from({ length: 3 }, (_, i) =>
    new Date(start + i * HOUR).toISOString().slice(0, 16)
  );
  const marine: Record<string, (number | null)[]> = {
    wave_height: [0.6, 0.6, 0.6],
    wave_period: [5, 5, 5],
    wave_direction: [90, 90, 90],
    sea_surface_temperature: [12, 12, 12],
  };
  const wind: Record<string, (number | null)[]> = {
    wind_speed_10m: [12, 12, 12],
    wind_direction_10m: [250, 250, 250],
    wind_gusts_10m: [16, 16, 16],
  };
  const windTime = [...time];
  const upstream = { down: false };
  const fetchImpl: typeof fetch = async (input) => {
    if (upstream.down) return new Response('upstream down', { status: 503 });
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    expect(url.searchParams.get('timezone')).toBe('UTC');
    const isMarine = url.hostname === 'marine-api.open-meteo.com';
    if (!isMarine) expect(url.searchParams.get('wind_speed_unit')).toBe('kmh');
    return Response.json({
      hourly: { time: isMarine ? time : windTime, ...(isMarine ? marine : wind) },
    });
  };
  const stored = new Map<string, string>();
  const cache = {
    get: async (key: string) => stored.get(key) ?? null,
    put: async (key: string, value: string) => {
      stored.set(key, value);
    },
  };
  const request = (now = start) =>
    handleConditions(
      new URL('https://tonnta.test/conditions?spot=donabate'),
      cache,
      now,
      fetchImpl
    );
  return { marine, wind, windTime, upstream, stored, request };
}

async function decodeResponse(response: Response) {
  expect(response.status).toBe(200);
  const text = await response.text();
  expect(text).not.toMatch(ADVICE);
  const wire: unknown = JSON.parse(text);
  if (!isConditionsTimeline(wire)) throw new Error('HTTP response rejected by v3 decoder');
  return wire;
}

describe('Upstream-to-HTTP deterministic surf fixtures', () => {
  it.each([3.99, 4, 5])('passes a %s-second period through JSON unchanged', async (period) => {
    const fixture = upstreamFixture();
    fixture.marine.wave_period = [period, 5, 5];
    const wire = await decodeResponse(await fixture.request());
    expect(wire.hours[0]).toMatchObject({
      time: '2026-12-21T12:00:00Z',
      wavePeriodS: period,
      seaTempC: 12,
    });
    fixture.upstream.down = true;
    expect(await decodeResponse(await fixture.request())).toEqual(wire);
  });

  it('produces identical output for identical inputs and clock', async () => {
    const fixtures = [upstreamFixture(), upstreamFixture()];
    for (const fixture of fixtures) fixture.marine.wave_period = [3.99, 4, 5];
    // Both requests use fresh adapter work, not a cache replay.
    const [first, second] = await Promise.all(
      fixtures.map(async (fixture) => decodeResponse(await fixture.request()))
    );
    expect(second).toEqual(first);
  });

  it('distinguishes a valid zero sea from missing observations', async () => {
    const fixture = upstreamFixture();
    fixture.marine.wave_height = [0, 0.6, 0.6];
    fixture.marine.wave_period = [0, 5, 5];
    const wire = await decodeResponse(await fixture.request());
    expect(wire.hours[0]).toMatchObject({ waveHeightM: 0, wavePeriodS: 0 });
  });

  it.each([
    { label: 'missing height', field: 'wave_height', value: null },
    { label: 'negative height', field: 'wave_height', value: -1 },
    { label: 'zero period with waves', field: 'wave_period', value: 0 },
    { label: 'invalid direction', field: 'wave_direction', value: 361 },
  ])(
    'does not substitute a future hour for $label in the current hour',
    async ({ field, value }) => {
      const fixture = upstreamFixture();
      fixture.marine[field] = [value, 0.6, 0.6];
      const response = await fixture.request();
      expect(response.status).toBe(502);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.clone().json()).toEqual({ error: 'forecast unavailable' });
      const endpoint: typeof fetch = async () => response;
      await expect(
        fetchConditionsTimeline('https://tonnta.test/conditions', endpoint)
      ).rejects.toThrow('HTTP 502');
      expect(fixture.stored.size).toBe(0);
      fixture.upstream.down = true;
      expect((await fixture.request()).status).toBe(502);
    }
  );

  it('joins wind by timestamp, not array position, and rejects unmatched current coverage', async () => {
    const fixture = upstreamFixture();
    fixture.windTime.shift();
    for (const values of Object.values(fixture.wind)) values.shift();
    expect((await fixture.request()).status).toBe(502);
    const wire = await decodeResponse(await fixture.request(START + HOUR));
    expect(wire.hours[0]?.time).toBe('2026-12-21T13:00:00Z');
  });

  it('joins reordered wind timestamps to their own measurements, not marine positions', async () => {
    const fixture = upstreamFixture();
    fixture.windTime.reverse();
    // Wind rows now represent 14:00, 13:00, 12:00, respectively.
    fixture.wind.wind_speed_10m = [40, 28, 12];
    fixture.wind.wind_gusts_10m = [50, 32, 16];
    fixture.wind.wind_direction_10m = [90, 90, 250];
    const wire = await decodeResponse(await fixture.request());
    expect(
      wire.hours.map(({ time, windSpeedKmh, windGustKmh, windDirectionDeg }) => ({
        time,
        windSpeedKmh,
        windGustKmh,
        windDirectionDeg,
      }))
    ).toEqual([
      { time: '2026-12-21T12:00:00Z', windSpeedKmh: 12, windGustKmh: 16, windDirectionDeg: 250 },
      { time: '2026-12-21T13:00:00Z', windSpeedKmh: 28, windGustKmh: 32, windDirectionDeg: 90 },
      { time: '2026-12-21T14:00:00Z', windSpeedKmh: 40, windGustKmh: 50, windDirectionDeg: 90 },
    ]);
  });

  it('leaves a missing future hour out rather than bridging it', async () => {
    const fixture = upstreamFixture();
    fixture.marine.wave_height = [0.6, null, 0.6];
    const now = START + HOUR / 2;
    const wire = await decodeResponse(await fixture.request(now));
    expect(wire.hours.map((hour) => hour.time)).toEqual([
      '2026-12-21T12:00:00Z',
      '2026-12-21T14:00:00Z',
    ]);
    const entries = toTimelineEntries(wire, now);
    expect(currentEntry(entries, START + HOUR - 1)?.props.status).toBe('forecast');
    expect(currentEntry(entries, START + HOUR)?.props.status).toBe('unavailable');
  });

  it.each([
    { time: '2026-10-22T07:00:00Z', daylight: false },
    { time: '2026-10-22T08:00:00Z', daylight: true },
    { time: '2026-12-21T16:00:00Z', daylight: false },
  ])('preserves full-hour daylight at $time', async ({ time, daylight }) => {
    const now = Date.parse(time);
    const wire = await decodeResponse(await upstreamFixture(now).request());
    expect(wire.hours[0]?.daylight).toBe(daylight);
    const props = currentEntry(toTimelineEntries(wire, now), now)?.props;
    expect(props?.status).toBe(daylight ? 'forecast' : 'dark');
  });

  it.each([
    { date: '2026-03-28', range: '12:00–13:00' },
    { date: '2026-03-29', range: '13:00–14:00' },
    { date: '2026-10-24', range: '13:00–14:00' },
    { date: '2026-10-25', range: '12:00–13:00' },
  ])('keeps UTC validity but Dublin display across DST on $date', async ({ date, range }) => {
    const now = Date.parse(`${date}T12:00:00Z`);
    const wire = await decodeResponse(await upstreamFixture(now).request());
    expect(wire.hours[0]?.time).toBe(`${date}T12:00:00Z`);
    expect(wire.hours[0]?.validUntil).toBe(`${date}T13:00:00.000Z`);
    const entries = toTimelineEntries(wire, now);
    expect(currentEntry(entries, now)?.props.footer).toContain(range);
    expect(currentEntry(entries, now + HOUR)?.props.status).toBe('unavailable');
  });
});
