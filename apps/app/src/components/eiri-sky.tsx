import { useEffect, useRef, useState } from 'react';

import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import {
  SEA_BAND_DRIFT,
  SEA_BAND_HEIGHT,
  discLiftPx,
  moonLitPath,
  seaBandPath,
  seaBands,
  skyAboveHorizon,
} from '@tonnta/data';
import type { MoonPhase, SolarScene } from '@tonnta/data';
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
  const radius = sun ? 23 : MOON_RADIUS;
  const lift = discLiftPx(scene);
  const reduceMotion = useReduceMotion();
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
                stopOpacity={sun ? 0.3 + scene.glow * 0.4 : 0.1 + scene.moon.illumination * 0.3}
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
          {sun ? (
            <Circle
              cx={size.width * (scene.phase === 'day' ? 0.76 : 0.5)}
              cy={size.height - lift - radius}
              r={radius}
              fill="#FFE3AD"
              opacity={scene.phase === 'day' ? 0.55 : 1}
            />
          ) : (
            <MoonFace
              cx={size.width * 0.5}
              cy={size.height - lift - radius}
              r={radius}
              moon={scene.moon}
            />
          )}
          <Rect
            y={size.height - 1}
            width={size.width}
            height={1}
            fill="rgba(255, 236, 200, 0.9)"
            opacity={0.35 + scene.glow * 0.65}
          />
        </Svg>
      )}
      {size === undefined || sun ? null : (
        <Stars size={size} phase={scene.phase} still={reduceMotion} />
      )}
    </View>
  );
}

/** The moon is a little larger than the old plain disc, so its phase and craters read. */
const MOON_RADIUS = 18;

/** Crater spots: centre offsets and size as fractions of the moon's radius. */
const CRATERS = [
  { x: -0.34, y: -0.3, r: 0.2 },
  { x: 0.3, y: 0.12, r: 0.15 },
  { x: -0.06, y: 0.44, r: 0.12 },
  { x: 0.42, y: -0.4, r: 0.09 },
  { x: -0.5, y: 0.2, r: 0.1 },
] as const;

interface MoonFaceProps {
  cx: number;
  cy: number;
  r: number;
  moon: MoonPhase;
}

/**
 * The moon in tonight's phase: a dark face with a faint rim, so even a new
 * moon shows, then the lit part with craters clipped to it.
 */
function MoonFace({ cx, cy, r, moon }: MoonFaceProps) {
  const lit = moonLitPath(cx, cy, r, moon);
  return (
    <G testID="eiri-moon">
      <Circle
        cx={cx}
        cy={cy}
        r={r}
        fill="#1E2836"
        stroke="rgba(233, 237, 242, 0.28)"
        strokeWidth={1}
      />
      {lit === '' ? null : (
        <>
          <Defs>
            <ClipPath id="moon-lit">
              <Path d={lit} />
            </ClipPath>
          </Defs>
          <Path d={lit} fill="#E9EDF2" />
          <G clipPath="url(#moon-lit)">
            {CRATERS.map((crater) => (
              <Circle
                key={`${String(crater.x)}-${String(crater.y)}`}
                cx={cx + crater.x * r}
                cy={cy + crater.y * r}
                r={crater.r * r}
                fill="#B7C1CE"
                opacity={0.8}
              />
            ))}
          </G>
        </>
      )}
    </G>
  );
}

/**
 * Star positions as fractions of the sky. They sit only where there are no
 * words: a band above the eyebrow, and low down either side of the moon. A
 * star next to text reads as punctuation.
 */
const STARS = [
  { x: 0.08, y: 0.035, size: 2, periodMs: 3400, delayMs: 0 },
  { x: 0.31, y: 0.06, size: 1.5, periodMs: 4200, delayMs: 900 },
  { x: 0.52, y: 0.025, size: 2.5, periodMs: 3000, delayMs: 400 },
  { x: 0.74, y: 0.07, size: 1.5, periodMs: 3800, delayMs: 1500 },
  { x: 0.93, y: 0.04, size: 2, periodMs: 4600, delayMs: 200 },
  { x: 0.1, y: 0.8, size: 1.5, periodMs: 5000, delayMs: 700 },
  { x: 0.24, y: 0.88, size: 2, periodMs: 3600, delayMs: 1100 },
  { x: 0.78, y: 0.84, size: 2, periodMs: 4400, delayMs: 1800 },
  { x: 0.9, y: 0.76, size: 1.5, periodMs: 3900, delayMs: 1300 },
] as const;

interface StarsProps {
  size: Size;
  phase: SolarScene['phase'];
  still: boolean;
}

/** Stars over the night sky. Fewer and dimmer at dusk and before dawn, and still when motion is reduced. */
function Stars({ size, phase, still }: StarsProps) {
  const isNight = phase === 'night';
  const stars = isNight ? STARS : STARS.slice(0, 4);
  const peak = isNight ? 0.9 : 0.5;
  return (
    <>
      {stars.map((star) => (
        <Star
          key={`${String(star.x)}-${String(star.y)}`}
          left={star.x * size.width}
          top={star.y * size.height}
          size={star.size}
          periodMs={star.periodMs}
          delayMs={star.delayMs}
          peak={peak}
          still={still}
        />
      ))}
    </>
  );
}

interface StarProps {
  left: number;
  top: number;
  size: number;
  periodMs: number;
  delayMs: number;
  peak: number;
  still: boolean;
}

/** One star that fades between dim and bright. It animates opacity only. */
function Star({ left, top, size, periodMs, delayMs, peak, still }: StarProps) {
  const opacity = useRef(new Animated.Value(peak * 0.6)).current;
  useEffect(() => {
    if (still) {
      opacity.setValue(peak * 0.6);
      return undefined;
    }
    const half = periodMs / 2;
    const twinkle = Animated.sequence([
      Animated.delay(delayMs),
      Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, {
            toValue: peak,
            duration: half,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: peak * 0.25,
            duration: half,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      ),
    ]);
    twinkle.start();
    return () => twinkle.stop();
  }, [delayMs, opacity, peak, periodMs, still]);
  return (
    <Animated.View
      testID="eiri-star"
      style={{
        position: 'absolute',
        left,
        top,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: '#F4F1E6',
        opacity,
      }}
    />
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
