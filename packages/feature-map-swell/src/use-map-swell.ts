import { useEffect, useMemo, useRef, useState } from 'react';

import { decodeTile, sampleFrameBytes, sampleManifest, seaField } from '@tonnta/swell-map';
import type { SeaField, SwellMapFrame, SwellMapManifest, TileName } from '@tonnta/swell-map';

import { frameKey, frameLoad } from './frame-load';
import type { FrameLoad } from './frame-load';

/**
 * Where a screen gets its swell run. The website reads frame images through
 * the browser; the app supplies its own reader. The rest of the feature does
 * not care which.
 */
export interface SwellSource {
  /** True when the run is invented. A screen must say so. */
  sample: boolean;
  loadManifest: () => Promise<SwellMapManifest>;
  /** RGBA bytes of one frame, as the encoder wrote them. */
  loadFrame: (
    manifest: SwellMapManifest,
    frame: SwellMapFrame,
    index: number
  ) => Promise<Uint8ClampedArray>;
  /** The frame to open on. Defaults to the first. */
  startIndex?: (manifest: SwellMapManifest) => number;
}

/** An invented run for end-to-end builds and design work. Never a forecast. */
export function sampleSwellSource(): SwellSource {
  return {
    sample: true,
    loadManifest: () => Promise.resolve(sampleManifest()),
    loadFrame: (manifest, _frame, index) => Promise.resolve(sampleFrameBytes(manifest, index)),
  };
}

export type MapSwellState =
  /** The screen has no swell source. Nothing was asked for, so nothing failed. */
  | { status: 'no-source' }
  | { status: 'loading' }
  | { status: 'unavailable' }
  | {
      status: 'ready';
      manifest: SwellMapManifest;
      frame: SwellMapFrame;
      frameIndex: number;
      /** Whether the selected frame has arrived. */
      load: FrameLoad;
      /** The selected frame's sea. Undefined until it has loaded, never an earlier frame's. */
      field: SeaField | undefined;
      sample: boolean;
    };

export interface MapSwell {
  state: MapSwellState;
  tile: TileName;
  setTile: (tile: TileName) => void;
  setFrameIndex: (index: number) => void;
  /** Request the selected frame again after it failed. */
  retryFrame: () => void;
}

/**
 * What a run that has not arrived is doing. Only a source that was asked and
 * failed is unavailable: a screen with no source has nothing to report.
 */
export function pendingSwellStatus(
  hasSource: boolean,
  failed: boolean
): 'no-source' | 'loading' | 'unavailable' {
  if (!hasSource) return 'no-source';
  return failed ? 'unavailable' : 'loading';
}

/** Loads a swell run and decodes the chosen frame and tile. */
export function useMapSwell(source: SwellSource | undefined): MapSwell {
  const [manifest, setManifest] = useState<SwellMapManifest>();
  const [failed, setFailed] = useState(false);
  const [tile, setTile] = useState<TileName>('swell1');
  const [frameIndex, setFrameIndex] = useState(0);
  const [pixels, setPixels] = useState<{ key: string; bytes: Uint8ClampedArray }>();
  const [failedKey, setFailedKey] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const frames = useRef(new Map<string, Promise<Uint8ClampedArray>>());

  useEffect(() => {
    if (source === undefined) return;
    let cancelled = false;
    source
      .loadManifest()
      .then((loaded) => {
        if (cancelled) return;
        setFrameIndex(source.startIndex?.(loaded) ?? 0);
        setManifest(loaded);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [source]);

  useEffect(() => {
    if (source === undefined || manifest === undefined) return;
    const frame = manifest.frames[frameIndex];
    if (frame === undefined) return;
    const key = `${manifest.run}/${frame.file}`;
    let pending = frames.current.get(key);
    if (pending === undefined) {
      pending = source.loadFrame(manifest, frame, frameIndex);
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
  }, [source, manifest, frameIndex, attempt]);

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

  const frame = manifest?.frames[frameIndex];
  let state: MapSwellState = { status: pendingSwellStatus(source !== undefined, failed) };
  if (source !== undefined && manifest !== undefined && frame !== undefined) {
    const load = frameLoad({
      selected,
      loaded: pixels?.key,
      failed: failedKey,
      decoded: field !== undefined,
    });
    state = { status: 'ready', manifest, frame, frameIndex, load, field, sample: source.sample };
  }
  function retryFrame() {
    if (selected !== undefined) frames.current.delete(selected);
    setPixels((current) => (current?.key === selected ? undefined : current));
    setAttempt((current) => current + 1);
  }
  return { state, tile, setTile, setFrameIndex, retryFrame };
}
