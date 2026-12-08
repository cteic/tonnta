import { useEffect, useRef, useState } from 'react';

import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import {
  DISC_DIAMETER_PX,
  discLiftPx,
  SEA_BAND_DRIFT,
  SEA_BAND_HEIGHT,
  seaBandPath,
  seaBands,
  skyAboveHorizon,
} from '@tonnta/data';
import type { SolarScene } from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';

import { useReduceMotion } from '@/lib/use-reduce-motion';

/**
 * Éirí on native: the same computed sky, disc, horizon glow and sea bands as
 * the website's default hero. The numbers come from `@tonnta/data`; this file
 * only draws them with SVG.
 */

/** Text on the water below the horizon, which is dark in every phase. */
export const WATER_TEXT = '#EDEDE2';
export const WATER_TEXT_MUTED = 'rgba(214, 224, 219, 0.8)';

/** How tall the sea bands sit at the bottom of the card. */
export const SEA_BANDS_TALL = 140;

interface Size {
  width: number;
  height: number;
}

function useSize(): [Size | undefined, (event: LayoutChangeEvent) => void] {
  const [size, setSize] = useState<Size | undefined>();
  return [
    size,
    (event) => {
      const { width, height } = event.nativeEvent.layout;
      setSize((previous) =>
        previous?.width === width && previous.height === height ? previous : { width, height }
      );
    },
  ];
}

interface EiriSkyProps {
  scene: SolarScene;
}

/** The sky above the horizon, filling its parent; the horizon is the parent's bottom edge. */
export function EiriSky({ scene }: EiriSkyProps) {
  const [size, onLayout] = useSize();
  const sun = scene.disc === 'sun';
  const radius = DISC_DIAMETER_PX[scene.disc] / 2;
  const lift = discLiftPx(scene);
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={onLayout}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="eiri-sky"
    >
      {size === undefined ? null : (
        <Svg width={size.width} height={size.height}>
          <Defs>
            <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
              {skyAboveHorizon(scene).map((stop) => (
                <Stop key={stop.offset} offset={stop.offset} stopColor={stop.colour} />
              ))}
            </LinearGradient>
            <LinearGradient id="glow" x1="0" y1="0" x2="0" y2="1">
              <Stop offset={0} stopColor="#E8A33D" stopOpacity={0} />
              <Stop offset={1} stopColor="#E8A33D" stopOpacity={0.15 + scene.glow * 0.45} />
            </LinearGradient>
            <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
              <Stop
                offset={0.45}
                stopColor={sun ? '#FFD28C' : '#DCE4F0'}
                stopOpacity={sun ? 0.3 + scene.glow * 0.4 : 0.35}
              />
              <Stop offset={1} stopColor={sun ? '#FFD28C' : '#DCE4F0'} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={size.width} height={size.height} fill="url(#sky)" />
          <Rect
            y={size.height - (18 + scene.glow * 26)}
            width={size.width}
            height={18 + scene.glow * 26}
            fill="url(#glow)"
          />
          <Circle
            testID="eiri-disc"
            cx={size.width * (scene.phase === 'day' ? 0.76 : 0.5)}
            cy={size.height - lift - radius}
            r={radius * 2.2}
            fill="url(#halo)"
          />
          <Circle
            cx={size.width * (scene.phase === 'day' ? 0.76 : 0.5)}
            cy={size.height - lift - radius}
            r={radius}
            fill={sun ? '#FFE3AD' : '#E9EDF2'}
            opacity={scene.phase === 'day' ? 0.55 : 1}
          />
          <Rect
            y={size.height - 1}
            width={size.width}
            height={1}
            fill="rgba(255, 236, 200, 0.9)"
            opacity={0.35 + scene.glow * 0.65}
          />
        </Svg>
      )}
    </View>
  );
}

interface EiriSeaProps {
  hour: HourlyConditions | undefined;
  colour: string;
}

/** The living sea bands along the bottom of the card, drifting unless motion is reduced. */
export function EiriSea({ hour, colour }: EiriSeaProps) {
  const reduceMotion = useReduceMotion();
  const bands = seaBands(hour);
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: SEA_BANDS_TALL,
        overflow: 'hidden',
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="eiri-sea"
    >
      {bands.map((band) => (
        <DriftingBand
          key={band.offsetY}
          d={seaBandPath(band, SEA_BAND_DRIFT * 2)}
          durationS={band.durationS}
          opacity={band.opacity}
          colour={colour}
          still={reduceMotion}
        />
      ))}
    </View>
  );
}

interface DriftingBandProps {
  d: string;
  durationS: number;
  opacity: number;
  colour: string;
  still: boolean;
}

function DriftingBand({ d, durationS, opacity, colour, still }: DriftingBandProps) {
  const shift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) {
      shift.setValue(0);
      return undefined;
    }
    const drift = Animated.loop(
      Animated.timing(shift, {
        toValue: -SEA_BAND_DRIFT,
        duration: durationS * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    drift.start();
    return () => drift.stop();
  }, [durationS, still, shift]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        bottom: 0,
        width: SEA_BAND_DRIFT * 2,
        height: SEA_BANDS_TALL,
        transform: [{ translateX: shift }],
      }}
    >
      <Svg
        width={SEA_BAND_DRIFT * 2}
        height={SEA_BANDS_TALL}
        viewBox={`0 0 ${SEA_BAND_DRIFT * 2} ${SEA_BAND_HEIGHT}`}
        preserveAspectRatio="none"
      >
        <Path d={d} fill={colour} opacity={opacity} />
      </Svg>
    </Animated.View>
  );
}
