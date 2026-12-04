import { SPOTS } from '@tonnta/data';

/**
 * Tonnta currently presents Irish surf forecasts only. Keep retired spots in
 * the shared registry so private history and other clients still resolve their IDs.
 */
export const PUBLIC_SURF_SPOTS = SPOTS.filter((spot) => spot.country === 'IE');

export function publicSurfSpot(spotId: string) {
  return PUBLIC_SURF_SPOTS.find((spot) => spot.id === spotId);
}
