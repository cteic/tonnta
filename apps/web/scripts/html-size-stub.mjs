// Preloaded into `next start` by html-size.mjs. Pins the clock and answers the
// upstream data requests from fixed sample data, so the home page renders the
// same HTML on every run and no request leaves the machine.

const NOW = Date.parse('2026-07-04T12:30:00Z');
const HOUR_MS = 3_600_000;
const RealDate = Date;

class FixedDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(NOW);
    else super(...args);
  }

  static now() {
    return NOW;
  }
}
// Next wraps Date and copies only its own static properties, so inherited ones must be restated.
FixedDate.UTC = RealDate.UTC;
FixedDate.parse = RealDate.parse;
globalThis.Date = FixedDate;

const START = Date.parse('2026-07-04T00:00:00Z');
const HOURS = Array.from({ length: 7 * 24 }, (_, i) => i);
const round = (value, places) => Number(value.toFixed(places));

function hourly(fields) {
  const series = {
    time: HOURS.map((i) => new RealDate(START + i * HOUR_MS).toISOString().slice(0, 16)),
  };
  for (const [key, at] of Object.entries(fields)) series[key] = HOURS.map(at);
  return { hourly: series };
}

const marine = hourly({
  wave_height: (i) => round(0.9 + 0.5 * Math.sin(i / 9), 2),
  wave_period: (i) => round(7 + 2 * Math.sin(i / 14), 1),
  wave_direction: (i) => 60 + (i % 40),
  sea_surface_temperature: (i) => round(14.5 + 0.5 * Math.sin(i / 24), 1),
  swell_wave_height: (i) => round(0.6 + 0.3 * Math.sin(i / 9), 2),
  swell_wave_period: (i) => round(9 + 2 * Math.sin(i / 14), 1),
  swell_wave_direction: (i) => 70 + (i % 30),
  secondary_swell_wave_height: (i) => round(0.3 + 0.1 * Math.sin(i / 7), 2),
  secondary_swell_wave_period: (i) => round(5 + Math.sin(i / 11), 1),
  secondary_swell_wave_direction: (i) => 120 + (i % 25),
  wind_wave_height: (i) => round(0.25 + 0.1 * Math.sin(i / 5), 2),
  wind_wave_period: (i) => round(3 + Math.sin(i / 8), 1),
  wind_wave_direction: (i) => 200 + (i % 35),
});

const wind = hourly({
  wind_speed_10m: (i) => round(14 + 8 * Math.sin(i / 6), 1),
  wind_direction_10m: (i) => (220 + i * 3) % 360,
  wind_gusts_10m: (i) => round(22 + 10 * Math.sin(i / 6), 1),
  weather_code: (i) => [0, 1, 2, 3, 61][i % 5],
});

// High and low water alternate every 6 h 12 min, from a day back to a week ahead.
const TIDE_STEP_MS = 6.2 * HOUR_MS;
const tides = {
  table: {
    columnNames: ['time', 'stationID', 'tide_time_category', 'Water_Level_ODMalin'],
    rows: Array.from({ length: 32 }, (_, i) => [
      new RealDate(START - 24 * HOUR_MS + i * TIDE_STEP_MS).toISOString().slice(0, 19) + 'Z',
      'Skerries',
      i % 2 === 0 ? 'HIGH' : 'LOW',
      i % 2 === 0 ? 1.7 : -1.6,
    ]),
  },
};

const buoy = {
  table: {
    columnNames: [
      'time',
      'station_id',
      'WaveHeight',
      'WavePeriod',
      'WindSpeed',
      'WindDirection',
      'SeaTemperature',
    ],
    rows: [['2026-07-04T12:00:00Z', 'M2', 0.9, 4.5, 13.4, 216, 14.6]],
  },
};

const waterQuality = { count: 0, length: 50, page: 1, list: [] };

const ROUTES = [
  ['https://marine-api.open-meteo.com/v1/marine', marine],
  ['https://api.open-meteo.com/v1/forecast', wind],
  ['https://erddap.marine.ie/erddap/tabledap/IMI_TidePrediction_HighLow.json', tides],
  ['https://erddap.marine.ie/erddap/tabledap/IWBNetwork.json', buoy],
  ['https://data.epa.ie/bw/api/v1/alerts', waterQuality],
];

// The upstream answers are dated five minutes before the pinned clock, as a cached answer would be.
const READ_AT = new RealDate(NOW - 5 * 60_000).toUTCString();

const realFetch = globalThis.fetch;

globalThis.fetch = async function stubbedFetch(input, init) {
  const url = input instanceof Request ? input.url : String(input);
  const route = ROUTES.find(([prefix]) => url.startsWith(prefix));
  if (route !== undefined) return Response.json(route[1], { headers: { date: READ_AT } });
  const { hostname } = new URL(url);
  if (hostname === 'localhost' || hostname === '127.0.0.1') return realFetch(input, init);
  return new Response(`html-size stub: no sample data for ${url}`, { status: 503 });
};
