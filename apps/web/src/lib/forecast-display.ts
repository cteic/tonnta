import { compassPoint, getSpot, WIND_STATE_LABEL } from '@tonnta/data';
import type { TideEvent } from '@tonnta/types';

import type { ForecastSnapshot } from './forecast-snapshots';

/** A timestamp in the spot's own time zone, for example "Mon 9 Nov 2026, 12:00 GMT". */
export function formatWhen(timestamp: string, spotId: string): string {
  return new Intl.DateTimeFormat('en-IE', {
    timeZone: getSpot(spotId)?.timezone ?? 'Europe/Dublin',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(timestamp));
}

export function formatTide(event: TideEvent, spotId: string): string {
  return `${event.kind === 'high' ? 'High' : 'Low'} ${event.heightM.toFixed(2)} m at ${formatWhen(event.time, spotId)}`;
}

export interface ForecastDisplay {
  waves: string;
  wind: string;
  seaTemp: string;
  /** Undefined when no tide was saved. */
  tide: string | undefined;
  timing: string;
}

/** The text a saved forecast shows in the diary. Raw values only. */
export function forecastDisplay(snapshot: ForecastSnapshot, spotId: string): ForecastDisplay {
  const { hour, tide } = snapshot;
  const tideTurns = tide === undefined ? [] : [tide.previous, tide.next];
  return {
    waves: `Waves ${hour.waveHeightM.toFixed(1)} m open water · ${hour.wavePeriodS.toFixed(1)} s · from ${compassPoint(hour.waveDirectionDeg)} (${String(Math.round(hour.waveDirectionDeg))}°)`,
    wind: `Wind ${String(Math.round(hour.windSpeedKmh))} km/h, gusts ${String(Math.round(hour.windGustKmh))} km/h · from ${compassPoint(hour.windDirectionDeg)} (${String(Math.round(hour.windDirectionDeg))}°), ${WIND_STATE_LABEL[hour.windState]}`,
    seaTemp: `Sea temperature ${hour.seaTempC === undefined ? 'Unknown' : `${hour.seaTempC.toFixed(1)}°C`}`,
    tide:
      tide === undefined
        ? undefined
        : `Tide (metres relative to ${tide.datum}): ${tideTurns
            .filter((event): event is TideEvent => event !== undefined)
            .map((event) => formatTide(event, spotId))
            .join('; ')}`,
    timing: `For ${formatWhen(snapshot.targetHour, spotId)}. Sources checked ${formatWhen(snapshot.checkedAt, spotId)}; saved ${formatWhen(snapshot.capturedAt, spotId)}.`,
  };
}
