import type { HourlyConditions } from '@tonnta/types';

/** WMO weather codes for thunderstorms: 95, and 96 or 99 with hail. */
const THUNDERSTORM_CODES: readonly number[] = [95, 96, 97, 99];

/** Lightning means out of the water, whatever the waves are doing. */
export function isThunderstorm(hour: HourlyConditions): boolean {
  return hour.weatherCode !== undefined && THUNDERSTORM_CODES.includes(hour.weatherCode);
}

export const THUNDERSTORM_REASON =
  'Thunderstorms forecast. Lightning risk, so stay out of the water.';

export type SeaTempBand = 'baltic' | 'bracing' | 'fresh' | 'mild' | 'warm';

export interface SeaTemp {
  band: SeaTempBand;
  label: string;
  /** What to wear, for an Irish beach. */
  advice: string;
}

/** Lower bound of each band in °C, warmest first. */
const SEA_TEMP_BANDS: readonly { from: number; temp: SeaTemp }[] = [
  { from: 19, temp: { band: 'warm', label: 'Warm', advice: 'Togs and in you go.' } },
  {
    from: 16,
    temp: {
      band: 'mild',
      label: 'Mild',
      advice: 'Togs are fine for a swim; a wetsuit for longer.',
    },
  },
  {
    from: 13,
    temp: { band: 'fresh', label: 'Fresh', advice: 'A wetsuit for a proper swim, togs for a dip.' },
  },
  {
    from: 10,
    temp: {
      band: 'bracing',
      label: 'Bracing',
      advice: 'Wetsuit, or a quick dip and straight out.',
    },
  },
];

const COLDEST: SeaTemp = {
  band: 'baltic',
  label: 'Baltic',
  advice: 'Cold-water shock territory. Wetsuit, gloves, and never alone.',
};

export function seaTempBand(seaTempC: number): SeaTemp {
  return SEA_TEMP_BANDS.find((entry) => seaTempC >= entry.from)?.temp ?? COLDEST;
}

export interface ForecastWeather {
  sky: 'clear' | 'partial' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';
  label: string;
}

const weatherByCode = new Map<number, ForecastWeather>([
  [0, { sky: 'clear', label: 'Clear' }],
  [1, { sky: 'clear', label: 'Mainly clear' }],
  [2, { sky: 'partial', label: 'Partly cloudy' }],
  [3, { sky: 'cloud', label: 'Overcast' }],
  [45, { sky: 'fog', label: 'Fog' }],
  [48, { sky: 'fog', label: 'Freezing fog' }],
  [51, { sky: 'rain', label: 'Light drizzle' }],
  [53, { sky: 'rain', label: 'Drizzle' }],
  [55, { sky: 'rain', label: 'Dense drizzle' }],
  [56, { sky: 'rain', label: 'Light freezing drizzle' }],
  [57, { sky: 'rain', label: 'Dense freezing drizzle' }],
  [61, { sky: 'rain', label: 'Light rain' }],
  [63, { sky: 'rain', label: 'Rain' }],
  [65, { sky: 'rain', label: 'Heavy rain' }],
  [66, { sky: 'rain', label: 'Light freezing rain' }],
  [67, { sky: 'rain', label: 'Heavy freezing rain' }],
  [71, { sky: 'snow', label: 'Light snow' }],
  [73, { sky: 'snow', label: 'Snow' }],
  [75, { sky: 'snow', label: 'Heavy snow' }],
  [77, { sky: 'snow', label: 'Snow grains' }],
  [80, { sky: 'rain', label: 'Light showers' }],
  [81, { sky: 'rain', label: 'Rain showers' }],
  [82, { sky: 'rain', label: 'Violent showers' }],
  [85, { sky: 'snow', label: 'Snow showers' }],
  [86, { sky: 'snow', label: 'Heavy snow showers' }],
  [95, { sky: 'storm', label: 'Thunderstorm' }],
  [96, { sky: 'storm', label: 'Thunderstorm with hail' }],
  [97, { sky: 'storm', label: 'Heavy thunderstorm' }],
  [99, { sky: 'storm', label: 'Thunderstorm with heavy hail' }],
]);

export function forecastWeather(code: number | undefined): ForecastWeather | undefined {
  return code === undefined ? undefined : weatherByCode.get(code);
}
