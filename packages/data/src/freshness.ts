/** A retained screen must not masquerade as freshly checked conditions indefinitely. */
export const MAX_FORECAST_AGE_MS = 60 * 60 * 1000;

export function isForecastFresh(loadedAt: number, now: number): boolean {
  const age = now - loadedAt;
  return Number.isFinite(age) && age >= 0 && age < MAX_FORECAST_AGE_MS;
}

/** Buoys report hourly. A reading older than three hours is not current. */
export const BUOY_STALE_AFTER_MS = 3 * 60 * 60 * 1000;

export function isBuoyFresh(observedAt: string, now: number): boolean {
  const age = now - Date.parse(observedAt);
  return Number.isFinite(age) && age >= 0 && age <= BUOY_STALE_AFTER_MS;
}
