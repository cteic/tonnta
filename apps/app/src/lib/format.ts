import type { Verdict } from '@tonnta/types';

/** Display formatting, all in the spot's local clock. */

// Shared with the web app and the widgets, so their clocks agree.
export {
  BOARD_LABEL,
  WIND_STATE_LABEL,
  formatDayName,
  formatHour,
  formatHourRange,
} from '@tonnta/data';

export const VERDICT_LABEL: Record<Verdict, { english: string; irish: string }> = {
  go: { english: 'GO', irish: 'Téigh' },
  maybe: { english: 'MAYBE', irish: "B'fhéidir" },
  flat: { english: 'FLAT', irish: 'Ciúin' },
  blown: { english: 'BLOWN OUT', irish: 'Séidte' },
  unrated: { english: 'FACTS ONLY', irish: 'Fíricí amháin' },
};
