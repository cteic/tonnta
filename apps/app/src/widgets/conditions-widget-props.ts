/**
 * What the widget layout reads. Layouts cannot see module scope, so colours
 * travel in the props too.
 *
 * This file has no runtime imports on purpose: expo-widgets bundles the
 * layout files for the widget gallery with every package import stubbed out,
 * so anything they load at import time must be self-contained.
 *
 * Facts only: waves and wind for the hour. There is no verdict, reason or
 * board field to fill.
 */
export interface ConditionsWidgetProps {
  status: 'forecast' | 'dark' | 'unavailable';
  /** Small line above the waves: the spot's Irish name, or "Dorcha · Dark". */
  eyebrow: string;
  /** The large line: "0.7m @ 4s", or a short status when there is no forecast. */
  waves: string;
  /** "23km/h WSW cross-off · gusts 30km/h". Empty when there is no forecast. */
  wind: string;
  /** One plain sentence about the data, never advice. */
  note: string;
  footer: string;
  background: string;
  headlineColor: string;
  textColor: string;
  mutedColor: string;
}

/** Shown before the first successful fetch. Hex values are `colors.harbour`, `inkOnDark` and `mutedOnDark`. */
export const PLACEHOLDER_PROPS: ConditionsWidgetProps = {
  status: 'unavailable',
  eyebrow: 'Domhnach Bat',
  waves: 'Tonnta',
  wind: '',
  note: 'Open the app for waves and wind',
  footer: 'Donabate',
  background: '#0C1B22',
  headlineColor: '#E8ECEB',
  textColor: '#E8ECEB',
  mutedColor: '#A9BDBF',
};
