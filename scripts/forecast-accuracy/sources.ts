import type { Point } from './points.ts';
import { PermanentError, withRetry } from './retry.ts';
import { WAVE_MODELS } from './score.ts';

const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ERDDAP_URL = 'https://erddap.marine.ie/erddap/tabledap';

const USER_AGENT = 'forecast-accuracy-check/1.0';
const TIMEOUT_MS = 60_000;

/** The fields the app requests. Parity compares the worker with exactly this request. */
const APP_MARINE_FIELDS = 'wave_height,wave_period,wave_direction,sea_surface_temperature';
const APP_WIND_FIELDS = 'wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code';

/** The app's fields plus the parts other surf sites show: swell, wind waves and peak periods. */
const STUDY_MARINE_FIELDS = [
  'wave_height',
  'wave_period',
  'wave_peak_period',
  'wave_direction',
  'swell_wave_height',
  'swell_wave_period',
  'swell_wave_peak_period',
  'swell_wave_direction',
  'wind_wave_height',
  'wind_wave_period',
  'wind_wave_direction',
].join(',');

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function requestOnce(url: string): Promise<Response> {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.ok) return response;
  const message = `HTTP ${response.status} from ${new URL(url).host}`;
  // A busy or failing server may recover. A refused request will not.
  if (response.status === 429 || response.status >= 500) throw new Error(message);
  throw new PermanentError(message);
}

function request(url: string): Promise<Response> {
  return withRetry(() => requestOnce(url), sleep);
}

export async function fetchJson(url: string): Promise<unknown> {
  const response = await request(url);
  const body: unknown = await response.json();
  return body;
}

export async function fetchText(url: string): Promise<string> {
  const response = await request(url);
  return response.text();
}

function place(point: Point): Record<string, string> {
  return { latitude: String(point.latitude), longitude: String(point.longitude) };
}

export function appMarineUrl(point: Point): string {
  const params = new URLSearchParams({
    ...place(point),
    hourly: APP_MARINE_FIELDS,
    timezone: 'UTC',
    forecast_days: '7',
  });
  return `${MARINE_URL}?${params}`;
}

export function appWindUrl(point: Point): string {
  const params = new URLSearchParams({
    ...place(point),
    hourly: APP_WIND_FIELDS,
    wind_speed_unit: 'kmh',
    timezone: 'UTC',
    forecast_days: '7',
  });
  return `${FORECAST_URL}?${params}`;
}

export function studyMarineUrl(point: Point): string {
  const params = new URLSearchParams({
    ...place(point),
    hourly: STUDY_MARINE_FIELDS,
    models: WAVE_MODELS.map((model) => model.request).join(','),
    timezone: 'UTC',
    forecast_days: '7',
  });
  return `${MARINE_URL}?${params}`;
}

export function buoyUrl(lookbackHours: number): string {
  const fields =
    'station_id,time,latitude,longitude,WaveHeight,WavePeriod,Tp,MeanWaveDirection,Hmax,WindSpeed,WindDirection,Gust,QC_Flag';
  return `${ERDDAP_URL}/IWBNetwork.json?${fields}&time%3E=now-${lookbackHours}hours`;
}

export function tideGaugeUrl(station: string, lookbackHours: number): string {
  return (
    `${ERDDAP_URL}/IrishNationalTideGaugeNetwork.json?time,station_id,Water_Level_OD_Malin` +
    `&station_id=%22${encodeURIComponent(station)}%22&time%3E=now-${lookbackHours}hours`
  );
}

export function tidePredictionUrl(station: string, lookbackHours: number): string {
  return (
    `${ERDDAP_URL}/IMI-TidePrediction.json?time,stationID,Water_Level_ODM` +
    `&stationID=%22${encodeURIComponent(station)}%22` +
    `&time%3E=now-${lookbackHours}hours&time%3C=now`
  );
}
