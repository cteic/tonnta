import { describe, expect, it } from 'vitest';

import { getSpot } from '../spots';
import { fetchHourlyConditions } from './open-meteo';

const spot = getSpot('donabate');
if (spot === undefined) throw new Error('Donabate missing from registry');
const time = ['2026-07-04T10:00', '2026-07-04T11:00', '2026-07-04T12:00'];
const marine = {
  hourly: {
    time,
    wave_height: [0.6, 0.8, 0.5],
    wave_period: [6, 7, 5],
    wave_direction: [90, 90, 90],
    sea_surface_temperature: [null, 15.3, null],
  },
};
const wind = {
  hourly: {
    time,
    wind_speed_10m: [12, 12, 12],
    wind_direction_10m: [250, 250, 250],
    wind_gusts_10m: [16, 16, 16],
  },
};
function urlOf(input: Parameters<typeof fetch>[0]): URL {
  return new URL(input instanceof Request ? input.url : input);
}

describe('optional Open-Meteo swell components', () => {
  it('retains aggregate hours with partial values, zero height and absent components', async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = urlOf(input);
      if (url.pathname !== '/v1/marine') return Response.json(wind);
      expect(url.searchParams.get('forecast_days')).toBe('7');
      expect(url.searchParams.get('hourly')).toContain('secondary_swell_wave_period');
      return Response.json({
        hourly: {
          ...marine.hourly,
          swell_wave_height: [0.4, 0.6, 0.2],
          swell_wave_period: [6, 'invalid', 6],
          // Too short to align safely to timestamps.
          swell_wave_direction: [90],
          secondary_swell_wave_height: [null, 0.3, 0],
          secondary_swell_wave_period: [null, 12, 10],
          secondary_swell_wave_direction: [null, -1, 180],
        },
      });
    };
    const hours = await fetchHourlyConditions(spot, fakeFetch, { includeSwells: true });
    expect(hours.map((h) => h.waveHeightM)).toEqual([0.6, 0.8, 0.5]);
    expect(hours.map((h) => h.primarySwell)).toEqual([
      { heightM: 0.4, periodS: 6 },
      { heightM: 0.6 },
      { heightM: 0.2, periodS: 6 },
    ]);
    expect(hours.map((h) => h.secondarySwell)).toEqual([
      undefined,
      { heightM: 0.3, periodS: 12 },
      { heightM: 0 },
    ]);
  });

  it('retries the aggregate query only if the optional variables are rejected', async () => {
    const requests: string[] = [];
    const fakeFetch: typeof fetch = async (input) => {
      const url = urlOf(input);
      if (url.pathname !== '/v1/marine') return Response.json(wind);
      const fields = url.searchParams.get('hourly') ?? '';
      requests.push(fields);
      return Response.json(marine, { status: fields.includes('swell_wave') ? 400 : 200 });
    };
    expect(await fetchHourlyConditions(spot, fakeFetch, { includeSwells: true })).toHaveLength(3);
    expect(requests).toHaveLength(2);
    expect(requests[1]).not.toContain('swell_wave');
    requests.length = 0;
    expect(await fetchHourlyConditions(spot, fakeFetch)).toHaveLength(3);
    expect(requests).toHaveLength(1);
    expect(requests[0]).not.toContain('swell_wave');
  });
});
