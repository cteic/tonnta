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
