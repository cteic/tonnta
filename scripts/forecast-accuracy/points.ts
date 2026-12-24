import { SPOTS } from '../../packages/data/src/spots.ts';

export interface Point {
  id: string;
  kind: 'buoy' | 'spot';
  latitude: number;
  longitude: number;
}

/**
 * The Irish Weather Buoy Network stations that report waves. These are the
 * only measurements in the comparison. Positions are from the IWBNetwork
 * dataset on 23 December 2026. M4 is left out: it has not reported since March 2026.
 */
export const BUOYS: readonly Point[] = [
  { id: 'M2', kind: 'buoy', latitude: 53.4836, longitude: -5.4302 },
  { id: 'M3', kind: 'buoy', latitude: 51.215956, longitude: -10.548261 },
  { id: 'M5', kind: 'buoy', latitude: 51.690425, longitude: -6.704336 },
  { id: 'M6', kind: 'buoy', latitude: 53.07482, longitude: -15.88135 },
];

export function irishSpots(): Point[] {
  return SPOTS.filter((spot) => spot.country === 'IE').map((spot) => ({
    id: spot.id,
    kind: 'spot',
    latitude: spot.latitude,
    longitude: spot.longitude,
  }));
}

export function allPoints(): Point[] {
  return [...BUOYS, ...irishSpots()];
}
