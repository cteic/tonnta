'use client';

import { useMemo } from 'react';

import {
  cssMotionSheet,
  mapSwellScene,
  restingOpacity,
  sampleSwellSource,
  SWELL_CREST_COLOUR,
} from '@tonnta/feature-map-swell';
import type { SwellSource } from '@tonnta/feature-map-swell';
import { isSwellMapManifest } from '@tonnta/swell-map';
import type { SeaField, SwellMapManifest } from '@tonnta/swell-map';

import { loadFramePixels } from '@/components/swell-map-view';
import { frameIndexNearest, frameUrl, latestManifestUrl } from '@/lib/swell-map';

const liveSwellSource: SwellSource = {
  sample: false,
  async loadManifest() {
    const response = await fetch(latestManifestUrl());
    if (!response.ok) throw new Error(`manifest ${response.status}`);
    const body: unknown = await response.json();
    if (!isSwellMapManifest(body)) throw new Error('manifest has an unexpected shape');
    return body;
  },
  loadFrame: (manifest, frame) => loadFramePixels(frameUrl(manifest, frame)),
  startIndex: (manifest) => frameIndexNearest(manifest, Date.now()),
};

/** End-to-end builds draw an invented run, so captures do not depend on the network. */
export const WEB_SWELL_SOURCE: SwellSource =
  process.env.NEXT_PUBLIC_E2E === '1' ? sampleSwellSource() : liveSwellSource;

interface MapSwellLayerProps {
  field: SeaField;
  manifest: SwellMapManifest;
}

/** The sea under the Ireland map: flat bands by swell height, crests across the travel. */
export function MapSwellLayer({ field, manifest }: MapSwellLayerProps) {
  const scene = useMemo(() => mapSwellScene(field, manifest), [field, manifest]);
  return (
    <g aria-hidden="true">
      <style>{cssMotionSheet(scene.crests.map((layer) => layer.motion))}</style>
      {scene.bands.map((band) => (
        <path
          key={band.floorM}
          d={band.path}
          fill={band.fill}
          stroke={band.fill}
          strokeWidth="0.5"
        />
      ))}
      {scene.crests.map((layer) => (
        <path
          key={layer.key}
          className={layer.motion.name}
          d={layer.path}
          fill={SWELL_CREST_COLOUR}
          opacity={restingOpacity(layer)}
        />
      ))}
    </g>
  );
}
