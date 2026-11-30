import { formatHour } from './time-format';

/**
 * The words of the night screen. After dark there is no verdict and nobody
 * should be in the water, so every hero, on the web and in the app, prints
 * these same words whatever art sits behind them.
 */
export interface NightWords {
  /** "Dorcha · Dark" */
  eyebrow: string;
  /** "Dark now" in surf mode, "Out of the water" in swim mode. */
  heading: string;
  /** "It is dark at Donabate. Sunrise is at 08:12." */
  body: string;
}

export function nightWords(
  spotName: string,
  mode: 'surf' | 'swim',
  sunrise: string | undefined,
  timezone: string
): NightWords {
  const dark =
    mode === 'surf'
      ? `It is dark at ${spotName}.`
      : `It is dark at ${spotName}, so there is no verdict until it is light.`;
  const sun = sunrise === undefined ? '' : ` Sunrise is at ${formatHour(sunrise, timezone)}.`;
  return {
    eyebrow: 'Dorcha · Dark',
    heading: mode === 'surf' ? 'Dark now' : 'Out of the water',
    body: `${dark}${sun}`,
  };
}

/** "First light, 08:12:" ahead of the first-light preview. */
export function firstLightHeading(label: string): string {
  return `First light, ${label}:`;
}
