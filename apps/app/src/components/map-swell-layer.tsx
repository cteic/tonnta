import { useMemo, useState } from 'react';

import { StyleSheet, View } from 'react-native';

import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { IRELAND_MAP_BOX } from '@tonnta/data';
import {
  mapSwellScene,
  restingOpacity,
  styleKeyframes,
  SWELL_CREST_COLOUR,
} from '@tonnta/feature-map-swell';
import type { CrestLayer } from '@tonnta/feature-map-swell';
import type { SeaField, SwellMapManifest } from '@tonnta/swell-map';

import { useReduceMotion } from '@/lib/use-reduce-motion';

const VIEW_BOX = `0 0 ${IRELAND_MAP_BOX.width} ${IRELAND_MAP_BOX.height}`;
/** Each layer is a full-size drawing, so the app keeps to fewer, broader groups than the website. */
const CREST_GROUPS = { directionStepDeg: 45, phases: 2 };

interface CrestLayerViewProps {
  layer: CrestLayer;
  /** Screen points per map unit. Zero until the map has been measured. */
  scale: number;
  still: boolean;
}

function CrestLayerView({ layer, scale, still }: CrestLayerViewProps) {
  const moving = !still && scale > 0;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        moving
          ? {
              animationName: styleKeyframes(layer.motion, scale),
              animationDuration: `${layer.motion.durationMs}ms`,
              animationDelay: `${layer.motion.delayMs}ms`,
              animationIterationCount: 'infinite',
              animationTimingFunction: 'linear',
            }
          : { opacity: restingOpacity(layer) },
      ]}
    >
      <Svg width="100%" height="100%" viewBox={VIEW_BOX}>
        <Path d={layer.path} fill={SWELL_CREST_COLOUR} />
      </Svg>
    </Animated.View>
  );
}

interface MapSwellLayerProps {
  field: SeaField;
  manifest: SwellMapManifest;
}

/** The sea under the Ireland map: flat bands by swell height, crests across the travel. */
export function MapSwellLayer({ field, manifest }: MapSwellLayerProps) {
  const scene = useMemo(() => mapSwellScene(field, manifest, CREST_GROUPS), [field, manifest]);
  const [width, setWidth] = useState(0);
  const still = useReduceMotion();
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <Svg width="100%" height="100%" viewBox={VIEW_BOX}>
        {scene.bands.map((band) => (
          <Path key={band.floorM} d={band.path} fill={band.fill} />
        ))}
      </Svg>
      {scene.crests.map((layer) => (
        <CrestLayerView
          key={layer.key}
          layer={layer}
          scale={width / IRELAND_MAP_BOX.width}
          still={still}
        />
      ))}
    </View>
  );
}
