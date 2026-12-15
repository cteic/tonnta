import { compassPoint, formatDayName, formatHour, IRELAND_MAP_BOX } from '@tonnta/data';
import { coastCrests, readSeaAt, seaBandShapes } from '@tonnta/swell-map';
import type { SeaField, SeaReading, SwellMapFrame, SwellMapManifest } from '@tonnta/swell-map';

import { crestLayers } from './crest-layers';
import type { CrestLayer, CrestLayerOptions } from './crest-layers';

/** Darkest for the smallest swell, palest for the largest: the coast hero's sea, stacked. */
export const SWELL_BAND_FILLS = ['#27525b', '#316169', '#3f7377', '#538784', '#6f9e96', '#93b8ac'];
export const SWELL_CREST_COLOUR = '#D7EFE8';

export interface SwellBand {
  floorM: number;
  fill: string;
  path: string;
}

/** Everything a screen needs to draw the sea under the Ireland map. */
export interface MapSwellScene {
  bands: SwellBand[];
  crests: CrestLayer[];
}

export function mapSwellScene(
  field: SeaField,
  manifest: SwellMapManifest,
  crestOptions?: CrestLayerOptions
): MapSwellScene {
  const bands = seaBandShapes(field, manifest, IRELAND_MAP_BOX)
    .map((band, index) => ({
      floorM: band.floorM,
      fill: SWELL_BAND_FILLS[index] ?? '#93b8ac',
      path: band.path,
    }))
    .filter((band) => band.path !== '');
  return {
    bands,
    crests: crestLayers(coastCrests(field, manifest, IRELAND_MAP_BOX), crestOptions),
  };
}

/** The swell under a point of the map, in map units. */
export function swellAtMapPoint(
  field: SeaField,
  manifest: SwellMapManifest,
  point: { x: number; y: number }
): SeaReading | undefined {
  return readSeaAt(field, manifest, IRELAND_MAP_BOX, point.x, point.y);
}

/** A reading as one plain line: height, period and where it comes from. */
export function swellReadingLine(reading: SeaReading | undefined): string {
  if (reading === undefined) return 'No swell reading here.';
  if (reading.heightM < 0.05) return 'No swell of this kind here.';
  return `${reading.heightM.toFixed(1)} m at ${Math.round(reading.periodS)} s from ${compassPoint(reading.fromDeg)}`;
}

export const SWELL_TIMEZONE = 'Europe/Dublin';

/** "Fri 13:00", in Irish time, for the forecast time control. */
export function swellFrameLabel(frame: SwellMapFrame, timezone: string = SWELL_TIMEZONE): string {
  return `${formatDayName(frame.validTime, timezone)} ${formatHour(frame.validTime, timezone)}`;
}

/** The reading off a named beach, as one line. */
export function swellSpotLine(name: string, reading: SeaReading | undefined): string {
  return `Off ${name}: ${swellReadingLine(reading)}`;
}

/** Where the layer's numbers come from, and how to read the colours. */
export function swellProvenance(sample: boolean): string {
  const source = sample
    ? 'Sample data, not a forecast.'
    : 'Open-water model estimates from NOAA GFS-Wave, not breaking waves at the beach.';
  return `${source} Paler water is taller swell.`;
}
