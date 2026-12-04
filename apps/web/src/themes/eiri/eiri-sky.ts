import { solarScene } from '@tonnta/data';

/** A low Irish winter sun can stay under 10° well after dawn. Reserve the
 * amber illustration for the few degrees closest to the horizon. */
export function eiriSolarScene(date: Date, latitude: number, longitude: number) {
  return solarScene(date, latitude, longitude, { daylightFromDeg: 5 });
}

export function eiriLocalClock(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-IE', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: timezone,
  }).format(date);
}

/** Opacity only: forecast weather does not change astronomical altitude. */
export function daylightDiscOpacity(weatherCode: number | undefined): number {
  if (weatherCode === 0 || weatherCode === 1) return 0.9;
  if (weatherCode === 2) return 0.65;
  if (weatherCode === 3) return 0.34;
  if (weatherCode === 45 || weatherCode === 48) return 0.18;
  if (weatherCode !== undefined && weatherCode >= 51 && weatherCode <= 99) return 0.24;
  return 0.55;
}

export type SkyWeather = 'cloud' | 'overcast' | 'fog' | 'rain' | 'snow';

const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99]);

/** Decorative weather groups from Open-Meteo's WMO code, not live observations. */
export function skyWeather(weatherCode: number | undefined): SkyWeather | undefined {
  if (weatherCode === undefined) return undefined;
  if (weatherCode === 1 || weatherCode === 2) return 'cloud';
  if (weatherCode === 3) return 'overcast';
  if (weatherCode === 45 || weatherCode === 48) return 'fog';
  if (SNOW_CODES.has(weatherCode)) return 'snow';
  if (RAIN_CODES.has(weatherCode)) return 'rain';
  return undefined;
}
