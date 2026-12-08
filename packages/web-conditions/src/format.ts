import type { Verdict } from '@tonnta/types';

/** Display formatting, all in the spot's local clock (Europe/Dublin for v1). */

// Shared with the mobile app and the widgets, so their clocks agree.
export {
  BOARD_LABEL,
  WIND_STATE_LABEL,
  compassPoint,
  formatDayName,
  formatHour,
  formatHourRange,
} from '@tonnta/data';

export function formatDayDate(isoDateOrTime: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-IE', {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
  }).format(new Date(isoDateOrTime));
}

export const VERDICT_LABEL: Record<Verdict, { english: string; irish: string }> = {
  go: { english: 'GO', irish: 'Téigh' },
  maybe: { english: 'MAYBE', irish: "B'fhéidir" },
  flat: { english: 'FLAT', irish: 'Ciúin' },
  blown: { english: 'BLOWN OUT', irish: 'Séidte' },
  unrated: { english: 'FACTS ONLY', irish: 'Fíricí amháin' },
};
