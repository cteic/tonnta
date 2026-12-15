import { compassPoint, formatDayName, formatHour, SPOTS } from '@tonnta/data';
import type {
  CoastCrest,
  SeaReading,
  SwellMapFrame,
  SwellMapManifest,
  TileName,
} from '@tonnta/swell-map';

import { ALERTS_URL } from '@/lib/site';

/** The worker serves the data images the scheduled encoder job writes to R2. */
export const SWELL_MAP_BASE_URL = `${ALERTS_URL}/swell-map`;

export const SWELL_MAP_TIMEZONE = 'Europe/Dublin';

export const TILE_LABELS: Record<TileName, string> = {
  swell1: 'Swell 1',
  swell2: 'Swell 2',
  swell3: 'Swell 3',
  windsea: 'Wind sea',
};

export function latestManifestUrl(base: string = SWELL_MAP_BASE_URL): string {
  return `${base}/latest.json`;
}

export function frameUrl(
  manifest: SwellMapManifest,
  frame: SwellMapFrame,
  base: string = SWELL_MAP_BASE_URL
): string {
  return `${base}/runs/${manifest.run}/${frame.file}`;
}

/** "Fri 13:00", in Irish time, for the time slider. */
export function frameLabel(frame: SwellMapFrame, timezone: string = SWELL_MAP_TIMEZONE): string {
  return `${formatDayName(frame.validTime, timezone)} ${formatHour(frame.validTime, timezone)}`;
}

/** The frame closest to `now`, so the map opens on the present, not the model run time. */
export function frameIndexNearest(manifest: SwellMapManifest, now: number): number {
  let best = 0;
  let bestGap = Number.POSITIVE_INFINITY;
  manifest.frames.forEach((frame, index) => {
    const gap = Math.abs(Date.parse(frame.validTime) - now);
    if (gap < bestGap) {
      best = index;
      bestGap = gap;
    }
  });
  return best;
}

export interface MapSpot {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

/** Tonnta spots that fall inside the map's grid. */
export function spotsOnMap(manifest: SwellMapManifest): MapSpot[] {
  const { latNorth, latSouth, lonWest, lonEast } = manifest.grid;
  return SPOTS.filter(
    (spot) =>
      spot.latitude <= latNorth &&
      spot.latitude >= latSouth &&
      spot.longitude >= lonWest &&
      spot.longitude <= lonEast
  ).map(({ id, name, latitude, longitude }) => ({ id, name, latitude, longitude }));
}

export function frameKey(manifest: SwellMapManifest, frameIndex: number): string | undefined {
  const frame = manifest.frames[frameIndex];
  return frame === undefined ? undefined : `${manifest.run}/${frame.file}`;
}

export type FrameLoad = 'loading' | 'ready' | 'failed';

interface FrameLoadInput {
  selected: string | undefined;
  loaded: string | undefined;
  failed: string | undefined;
  decoded: boolean;
}

export function frameLoad({ selected, loaded, failed, decoded }: FrameLoadInput): FrameLoad {
  if (selected === undefined) return 'failed';
  if (loaded === selected) return decoded ? 'ready' : 'failed';
  return failed === selected ? 'failed' : 'loading';
}

export function readingLine(reading: SeaReading | undefined): string {
  if (reading === undefined) return 'No swell reading here.';
  if (reading.heightM < 0.05) return 'No swell of this kind here.';
  return `${reading.heightM.toFixed(1)} m at ${Math.round(reading.periodS)} s from ${compassPoint(reading.fromDeg)}`;
}

export interface CrestShape {
  transform: string;
  path: string;
  style: Record<string, string>;
}

export function crestShape(crest: CoastCrest, index: number): CrestShape {
  const half = crest.length / 2;
  return {
    transform: `translate(${crest.x} ${crest.y}) rotate(${crest.towardsDeg.toFixed(0)})`,
    path: `M${-half} 0Q0 ${(-crest.length * 0.3).toFixed(1)} ${half} 0Q0 ${(-crest.length * 0.14).toFixed(1)} ${-half} 0z`,
    style: {
      '--crest-time': `${(3.5 + crest.periodS * 0.28).toFixed(1)}s`,
      '--crest-delay': `${(-((index * 1.618) % 1) * 9).toFixed(2)}s`,
      '--crest-opacity': Math.min(0.85, 0.3 + crest.heightM * 0.14).toFixed(2),
    },
  };
}
