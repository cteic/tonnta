import type { ForecastWeather } from './weather';

interface CoastPath {
  d: string;
  fill: string;
}

const ink = '#102f40';
const cream = '#fff1cc';

function shape(fill: string, d: string): CoastPath {
  return { fill, d };
}

const coat = '#667983';
const coatBack = '#4a5b65';
const coatPale = '#d3dad6';
const coatSpot = '#36464f';

/**
 * A grey seal's head in profile, nose to the right: long straight nose, no ear
 * flaps, dark blotches on a grey coat, pale throat and a large dark eye.
 */
const seal = [
  shape(
    coat,
    'M-17 6C-17 -7 -15 -18 -8 -24C-3 -28 4 -28 9 -25C14 -22.5 19 -21 22.5 -18.5C25 -16.5 24.5 -12.5 21.5 -11.5C17 -10 13 -9.5 11 -6.5C11 -2 12 2 13 6Z'
  ),
  shape(
    coatBack,
    'M-17 6C-17 -7 -15 -18 -8 -24C-3 -28 4 -28 9 -25C3 -25.5 -3 -23 -6 -17C-9 -10 -9 -2 -8 6Z'
  ),
  shape(
    coatPale,
    'M22.6 -13C18 -13 12 -13.5 8 -9.5C4 -5 3.5 1 4 6H13C12 2 11 -2 11 -6.5C13 -9.5 17 -10 21.5 -11.5Q22.4 -12 22.6 -13Z'
  ),
  shape(
    coatSpot,
    'M-5.2 -10a2.2 1.6 0 1 0 4.4 0a2.2 1.6 0 1 0 -4.4 0M-12.8 -5a1.8 2.4 0 1 0 3.6 0a1.8 2.4 0 1 0 -3.6 0M-1.6 -2a1.6 2 0 1 0 3.2 0a1.6 2 0 1 0 -3.2 0M-6.2 -1a1.2 1.5 0 1 0 2.4 0a1.2 1.5 0 1 0 -2.4 0M-10.5 -15a1.5 1.9 0 1 0 3 0a1.5 1.9 0 1 0 -3 0'
  ),
  shape(
    '#10202a',
    'M21.4 -19.4Q24 -18.6 23.8 -16.6Q22 -17 21.4 -19.4Z M22.8 -13.4Q18 -12.6 14 -14.4Q18 -13.8 22.8 -13.9Z'
  ),
  shape(
    '#f4fbf8',
    'M18 -15.5L27.5 -18L18 -15Z M18 -15L28.5 -14L18 -14.5Z M17.5 -14.5L26.5 -9.5L17.5 -14Z'
  ),
  shape(coatPale, 'M4.5 -19.4a3.9 3.9 0 1 0 7.8 0a3.9 3.9 0 1 0 -7.8 0'),
  shape('#10202a', 'M5.799999999999999 -19.3a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0 -5.8 0'),
  shape('#ffffff', 'M8.700000000000001 -20.4a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0'),
];

const porpoise = [
  shape(
    ink,
    'M-18 3 Q-12 -4 -6 -5 L-7 -11 Q-2 -10 2 -6 C15 -8 24 -2 26 4 Q26 7 19 6 Q7 3 2 5 L-5 10 L-3 5 Q-11 4 -18 6 Q-21 10 -27 10 L-23 5 L-27 0 Q-21 0 -18 3'
  ),
  shape('#5b93a5', 'M-18 4 Q-4 -11 16 -2 Q19 -1 21 2 Q4 -2 -18 4'),
  shape('#cce8df', 'M-13 4 Q-2 0 10 2 L24 5 Q14 5 7 3 L-2 8 L1 4Z'),
  shape(cream, 'M16 1a1 1 0 1 0 2 0a1 1 0 1 0 -2 0'),
];

export function coastArt(kind: 'buoy' | 'seal' | 'porpoise', night: boolean): CoastPath[] {
  if (kind === 'seal') return seal;
  if (kind === 'porpoise') return porpoise;
  return [
    shape(ink, 'M-14 2V-4H-12L-9 -20L-2 -23V-34H2V-23L9 -20L12 -4H14V2Z'),
    shape('#ff743b', 'M-10 -4L-7 -19Q0 -22 7 -19L10 -4Z'),
    shape(cream, 'M-8 -15H8L9 -10H-9Z'),
    shape('#943920', 'M4 -19L7 -18L10 -4H6Z'),
    shape('#ffb15e', 'M-8 -5L-6 -19H-4L-6 -5Z'),
    shape(ink, 'M-4 -32V-37A4 4 0 0 1 4 -37V-32Z'),
    shape(night ? '#ffdf84' : '#ff922f', 'M-2.7 -34V-37A2.7 2.7 0 0 1 2.7 -37V-34Z'),
    shape(cream, 'M-1.6 -35V-38H0V-35Z M-14 0Q0 2 14 0Q3 5 -14 0'),
  ];
}

export interface WaterMark extends CoastPath {
  opacity: number;
}

/** What the buoy leaves on the water: its shadow, a ripple and its orange reflection. */
export const BUOY_WATER: WaterMark[] = [
  { fill: '#062732', opacity: 0.52, d: 'M-26 2a26 3 0 1 0 52 0a26 3 0 1 0 -52 0' },
  { fill: '#cbfbf4', opacity: 0.75, d: 'M-31 0Q-5 5 26 0Q17 5 -31 0M-9 7L13 6L4 8Z' },
  { fill: '#ff9460', opacity: 0.7, d: 'M-7 5H8L-3 7ZM-4 9H6L0 11Z' },
];

/** Where down a cloud bank its base starts to dissolve, so no bank ends on a ruled line. */
export const CLOUD_FADE_FROM = 0.5;

export function cloudBanks(partial: boolean) {
  return [
    {
      opacity: 0.36,
      d: 'M-50 72Q-20 42 17 51Q47 5 97 41Q121 32 141 56Q183 57 202 72Q65 78 -50 72Z',
    },
    {
      opacity: 0.45,
      d: 'M374 121Q401 102 428 106Q451 64 498 85Q525 37 588 81Q630 51 683 84V121Q522 128 374 121Z',
    },
    {
      opacity: 0.23,
      d: 'M-30 114Q83 70 127 96Q179 36 254 70Q339 0 432 85Q546 50 687 92V135Q236 108 -30 114Z',
    },
  ].slice(0, partial ? 2 : 3);
}

export interface VeilStop {
  /** 0 at the top of the sky, 1 on the horizon. */
  offset: number;
  colour: string;
  opacity: number;
}

const VEILS: Record<ForecastWeather['sky'], VeilStop[]> = {
  clear: [],
  partial: [],
  cloud: [
    { offset: 0, colour: '#647894', opacity: 0.65 },
    { offset: 0.85, colour: '#7c96a7', opacity: 0.29 },
    { offset: 1, colour: '#7c96a7', opacity: 0 },
  ],
  fog: [
    { offset: 0, colour: '#b6c4ca', opacity: 0 },
    { offset: 0.75, colour: '#b6c4ca', opacity: 0.6 },
    { offset: 1, colour: '#c7d6d9', opacity: 0.4 },
  ],
  storm: [
    { offset: 0, colour: '#384963', opacity: 0.65 },
    { offset: 1, colour: '#71849c', opacity: 0.4 },
  ],
  rain: [],
  snow: [],
};

/** After dark the veil keeps its shape and loses its light, so the night stays dark. */
const NIGHT_VEIL = '#1c2a40';

/**
 * The weather veil over the sky, top to horizon. Clear and partly cloudy
 * skies have none; rain and snow share the overcast veil.
 */
export function skyVeil(sky: ForecastWeather['sky'], night: boolean): VeilStop[] {
  const stops = sky === 'rain' || sky === 'snow' ? VEILS.cloud : VEILS[sky];
  return night ? stops.map((stop) => ({ ...stop, colour: NIGHT_VEIL })) : stops;
}

/** The cloud banks are pale by day and slate under the moon. */
export function cloudColour(night: boolean): string {
  return night ? '#899ab9' : '#f1f3ed';
}
