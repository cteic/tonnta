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

/** `value` to three decimal places, which keeps drawn coordinates short. */
export function thousandths(value: number): number {
  return Math.round(value * 1000) / 1000;
}
