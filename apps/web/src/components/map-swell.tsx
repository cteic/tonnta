'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { IRELAND_MAP_BOX } from '@tonnta/data';
import {
  coastCrests,
  decodeTile,
  isSwellMapManifest,
  sampleFrameBytes,
  sampleManifest,
  seaBandShapes,
  seaField,
} from '@tonnta/swell-map';
import type { SeaField, SwellMapManifest, TileName } from '@tonnta/swell-map';

import { loadFramePixels } from '@/components/swell-map-view';
import {
  crestShape,
  frameIndexNearest,
  frameKey,
  frameLoad,
  frameUrl,
  latestManifestUrl,
} from '@/lib/swell-map';
import type { FrameLoad } from '@/lib/swell-map';

/** End-to-end builds draw an invented run, so captures do not depend on the network. */
const SAMPLE_RUN = process.env.NEXT_PUBLIC_E2E === '1';

/** Darkest for the smallest swell, palest for the largest: the coast hero's sea, stacked. */
const BAND_FILLS = ['#27525b', '#316169', '#3f7377', '#538784', '#6f9e96', '#93b8ac'];
const CREST_COLOUR = '#D7EFE8';

export type MapSwellState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | {
      status: 'ready';
      manifest: SwellMapManifest;
      field: SeaField | undefined;
      frame: FrameLoad;
      frameIndex: number;
      sample: boolean;
    };

export interface MapSwell {
  state: MapSwellState;
  tile: TileName;
  setTile: (tile: TileName) => void;
  setFrameIndex: (index: number) => void;
  retryFrame: () => void;
}

/** Loads the latest swell run and decodes the chosen frame for the Ireland map. */
export function useMapSwell(): MapSwell {
  const [manifest, setManifest] = useState<SwellMapManifest>();
  const [failed, setFailed] = useState(false);
  const [tile, setTile] = useState<TileName>('swell1');
  const [frameIndex, setFrameIndex] = useState(0);
  const [pixels, setPixels] = useState<{ key: string; bytes: Uint8ClampedArray }>();
  const [failedKey, setFailedKey] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const frames = useRef(new Map<string, Promise<Uint8ClampedArray>>());

  useEffect(() => {
    if (SAMPLE_RUN) {
      setManifest(sampleManifest());
      return;
    }
    let cancelled = false;
    fetch(latestManifestUrl())
      .then(async (response) => {
        if (!response.ok) throw new Error(`manifest ${response.status}`);
        const body: unknown = await response.json();
        if (!isSwellMapManifest(body)) throw new Error('manifest has an unexpected shape');
        if (cancelled) return;
        setFrameIndex(frameIndexNearest(body, Date.now()));
        setManifest(body);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (manifest === undefined) return;
    const frame = manifest.frames[frameIndex];
    if (frame === undefined) return;
    const key = `${manifest.run}/${frame.file}`;
    let pending = frames.current.get(key);
    if (pending === undefined) {
      pending = SAMPLE_RUN
        ? Promise.resolve(sampleFrameBytes(manifest, frameIndex))
        : loadFramePixels(frameUrl(manifest, frame));
      frames.current.set(key, pending);
      setFailedKey((current) => (current === key ? undefined : current));
    }
    let cancelled = false;
    pending
      .then((bytes) => {
        if (!cancelled) setPixels({ key, bytes });
      })
      .catch(() => {
        frames.current.delete(key);
        if (!cancelled) setFailedKey(key);
      });
    return () => {
      cancelled = true;
    };
  }, [manifest, frameIndex, attempt]);

  const selected = manifest === undefined ? undefined : frameKey(manifest, frameIndex);
  const field = useMemo(() => {
    if (manifest === undefined || pixels === undefined || pixels.key !== selected) return undefined;
    if (!manifest.tiles.includes(tile)) return undefined;
    try {
      return seaField(decodeTile(pixels.bytes, manifest, tile));
    } catch {
      return undefined;
    }
  }, [manifest, pixels, tile, selected]);

  let state: MapSwellState = { status: 'loading' };
  if (manifest !== undefined) {
    const frame = frameLoad({
      selected,
      loaded: pixels?.key,
      failed: failedKey,
      decoded: field !== undefined,
    });
    state = { status: 'ready', manifest, field, frame, frameIndex, sample: SAMPLE_RUN };
  } else if (failed) {
    state = { status: 'unavailable' };
  }
  function retryFrame() {
    if (selected !== undefined) frames.current.delete(selected);
    setPixels((current) => (current?.key === selected ? undefined : current));
    setAttempt((current) => current + 1);
  }
  return { state, tile, setTile, setFrameIndex, retryFrame };
}

interface MapSwellLayerProps {
  field: SeaField;
  manifest: SwellMapManifest;
}

/** The sea under the Ireland map: flat bands by swell height, crests across the travel. */
export function MapSwellLayer({ field, manifest }: MapSwellLayerProps) {
  const bands = useMemo(() => seaBandShapes(field, manifest, IRELAND_MAP_BOX), [field, manifest]);
  const crests = useMemo(() => coastCrests(field, manifest, IRELAND_MAP_BOX), [field, manifest]);
  return (
    <g aria-hidden="true">
      {bands.map((band, index) => (
        <path
          key={band.floorM}
          d={band.path}
          fill={BAND_FILLS[index] ?? '#93b8ac'}
          stroke={BAND_FILLS[index] ?? '#93b8ac'}
          strokeWidth="0.5"
        />
      ))}
      {crests.map((crest, index) => {
        const shape = crestShape(crest, index);
        return (
          <g key={`${crest.x}-${crest.y}`} transform={shape.transform}>
            <path className="map-crest" style={shape.style} d={shape.path} fill={CREST_COLOUR} />
          </g>
        );
      })}
    </g>
  );
}

export const MAP_BAND_KEY = BAND_FILLS;
