import { useEffect, useRef, useState } from 'react';

import { Animated, Easing } from 'react-native';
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
  beachLandmark,
  CLOUD_FADE_FROM,
  cloudBanks,
  cloudColour,
  COAST_HEIGHT,
  DISC_DIAMETER_PX,
  discLiftPx,
  discTopPx,
  driftingBands,
  HORIZON_FADE_PX,
  moonCraterCircles,
  moonLitPath,
  SEA_BAND_HEIGHT,
  SEA_CREST,
  skyAboveHorizon,
  skyTextBackdrop,
  skyVeil,
} from '@tonnta/data';
import type { forecastWeather, MoonPhase, SolarScene } from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';
import { YStack } from '@tonnta/ui';

import { placeStars } from '@/lib/eiri-stars';
import type { PlacedStar } from '@/lib/eiri-stars';
import { precipitationMarks } from '@/lib/precipitation';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { useTwinkle } from '@/lib/use-twinkle';

import { CoastLife } from './coast-life';

type Sky = NonNullable<ReturnType<typeof forecastWeather>>['sky'];

interface PrecipitationProps extends Size {
  snow: boolean;
  still: boolean;
}

function Precipitation({ width, height, snow, still }: PrecipitationProps) {
  const progress = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (still) {
      progress.setValue(0.5);
      return undefined;
    }
    progress.setValue(0);
    const fall = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: snow ? 5000 : 1650,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      })
    );
    fall.start();
    return () => fall.stop();
  }, [snow, still, progress]);
  return <Falling width={width} height={height} snow={snow} progress={progress} />;
}

interface FallingProps extends Size {
  snow: boolean;
  progress: Animated.Value;
}

/** The rain or snow itself, moved and faded by `progress`. */
function Falling({ width, height, snow, progress }: FallingProps) {
  const inputRange = [0, 1];
  return (
    <YStack
      position="absolute"
      top={0}
      right={0}
      bottom={0}
      left={0}
      overflow="hidden"
      testID={snow ? 'coast-snow' : 'coast-rain'}
    >
      <Animated.View
        style={{
          opacity: progress.interpolate({
            inputRange: [0, 0.2, 0.8, 1],
            outputRange: [0, 0.55, 0.55, 0],
          }),
          transform: [
            { translateX: progress.interpolate({ inputRange, outputRange: [6, -6] }) },
            { translateY: progress.interpolate({ inputRange, outputRange: [-32, 32] }) },
          ],
        }}
      >
        <Svg width={width} height={height}>
          {precipitationMarks(width, height).map(({ x, y }, i) =>
            snow ? (
              <Circle key={i} cx={x} cy={y} r={1.6} fill="#fafbff" />
            ) : (
              <Path
                key={i}
                d={`M${x} ${y}l-2 9`}
                stroke="#fafbff"
                strokeLinecap="round"
                strokeWidth={1.2}
              />
            )
          )}
        </Svg>
      </Animated.View>
    </YStack>
  );
}

function WeatherVeil({ sky, width, height, night }: Size & { sky: Sky; night: boolean }) {
  const veil = skyVeil(sky, night);
  const banksTall = Math.min(90, width * 0.26);
  return (
    <G>
      {veil.length === 0 ? null : (
        <>
          <Defs>
            <LinearGradient id="veil" x1="0" y1="0" x2="0" y2="1">
              {veil.map((stop) => (
                <Stop
                  key={stop.offset}
                  offset={stop.offset}
                  stopColor={stop.colour}
                  stopOpacity={stop.opacity}
                />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width={width} height={height} fill="url(#veil)" />
        </>
      )}
      {sky === 'fog' ? null : (
        <G
          transform={`translate(0 ${height - 10 - banksTall}) scale(${width / 640} ${banksTall / 200})`}
        >
          <Defs>
            <LinearGradient id="cloud" x1="0" y1="0" x2="0" y2="1">
              <Stop offset={CLOUD_FADE_FROM} stopColor={cloudColour(night)} stopOpacity={1} />
              <Stop offset={1} stopColor={cloudColour(night)} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {cloudBanks(sky === 'partial').map(({ d, opacity }) => (
            <Path key={d} d={d} fill="url(#cloud)" opacity={opacity} />
          ))}
        </G>
      )}
    </G>
  );
}

/**
 * Éirí on native: the same computed sky, disc, horizon glow and sea bands as
 * the website's default hero. The numbers come from `@tonnta/data`; this file
 * only draws them with SVG.
 */

/** Text on the water below the horizon, which is dark in every phase. */
export const WATER_TEXT = '#EDEDE2';
export const WATER_TEXT_MUTED = 'rgba(214, 224, 219, 0.8)';

/** How tall the sea bands sit at the bottom of the card. */
export const SEA_BANDS_TALL = COAST_HEIGHT;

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
  spotId: string;
  sky: Sky | undefined;
  scene: SolarScene;
}

/** The sky above the horizon, filling its parent; the horizon is the parent's bottom edge. */
export function EiriSky({ scene, sky, spotId }: EiriSkyProps) {
  const [size, onLayout] = useSize();
  const reduceMotion = useReduceMotion();
  return (
    <YStack
      pointerEvents="none"
      position="absolute"
      top={0}
      right={0}
      bottom={0}
      left={0}
      overflow="hidden"
      onLayout={onLayout}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="eiri-sky"
    >
      {size === undefined ? null : (
        <SkyLayers size={size} scene={scene} sky={sky} spotId={spotId} still={reduceMotion} />
      )}
    </YStack>
  );
}

interface SkyLayersProps extends EiriSkyProps {
  size: Size;
  still: boolean;
}

/** Everything drawn in the sky, once the card has been measured. */
function SkyLayers({ size, scene, sky, spotId, still }: SkyLayersProps) {
  const landmark = beachLandmark(spotId);
  const landmarkWidth = Math.min(size.width * 0.39, 195);
  const hidden = scene.disc === 'moon' && discTopPx(scene) <= 0;
  const veiled = sky !== undefined && sky !== 'clear' && sky !== 'partial';
  const backdrop = skyTextBackdrop(scene, veiled);
  const discOpacity = veiled ? 0.25 : 1;
  const sun = scene.disc === 'sun';
  const radius = DISC_DIAMETER_PX[scene.disc] / 2;
  const lift = discLiftPx(scene);
  return (
    <>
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
          opacity={sun ? 1 : 0}
        />
        <G opacity={hidden ? 0 : discOpacity}>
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
        </G>
        {landmark && (
          <G
            transform={`translate(${landmark.side === 'left' ? 0 : size.width - landmarkWidth} ${size.height - (landmarkWidth * 52) / 180}) scale(${landmarkWidth / 180})`}
            opacity={veiled ? 0.58 : 0.87}
          >
            <Path d={landmark.path} fillRule="evenodd" fill={sun ? scene.water : '#040c16'} />
          </G>
        )}
        {sky === undefined || sky === 'clear' ? null : (
          <WeatherVeil sky={sky} width={size.width} height={size.height} night={!sun} />
        )}
        {sun ? (
          <Rect
            y={size.height - 1}
            width={size.width}
            height={1}
            fill="rgba(255, 236, 200, 0.9)"
            opacity={0.35 + scene.glow * 0.65}
          />
        ) : null}
      </Svg>
      {sky === 'rain' || sky === 'storm' || sky === 'snow' ? (
        <Precipitation {...size} snow={sky === 'snow'} still={still} />
      ) : null}
      {sun ? null : (
        // Over the rain, so falling drops fade into the water with the sky.
        <Svg
          width={size.width}
          height={HORIZON_FADE_PX}
          style={{ position: 'absolute', left: 0, bottom: 0 }}
        >
          <Defs>
            <LinearGradient id="nightFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset={0} stopColor={scene.water} stopOpacity={0} />
              <Stop offset={0.9} stopColor={scene.water} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect height={HORIZON_FADE_PX} width={size.width} fill="url(#nightFade)" />
        </Svg>
      )}
      {backdrop.opacity > 0 ? (
        <YStack position="absolute" top={0} right={0} bottom={0} left={0}>
          <Svg width={size.width} height={size.height}>
            <Defs>
              <LinearGradient id="textFade" x1="0" x2="0" y1="0" y2="1">
                <Stop
                  offset={Math.max(0, 1 - 70 / size.height)}
                  stopColor={backdrop.colour}
                  stopOpacity={backdrop.opacity}
                />
                <Stop
                  offset={Math.max(0, 1 - 12 / size.height)}
                  stopColor={backdrop.colour}
                  stopOpacity={0}
                />
              </LinearGradient>
            </Defs>
            <Rect width={size.width} height={size.height} fill="url(#textFade)" />
          </Svg>
        </YStack>
      ) : null}
      {sun || (sky !== undefined && sky !== 'clear' && sky !== 'partial') ? null : (
        <Stars size={size} phase={scene.phase} still={still} />
      )}
    </>
  );
}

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
            {moonCraterCircles(cx, cy, r).map((crater) => (
              <Circle
                key={`${String(crater.cx)}-${String(crater.cy)}`}
                cx={crater.cx}
                cy={crater.cy}
                r={crater.r}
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

interface StarsProps {
  size: Size;
  phase: SolarScene['phase'];
  still: boolean;
}

/** Stars over the night sky. Fewer and dimmer at dusk and before dawn, and still when motion is reduced. */
function Stars({ size, phase, still }: StarsProps) {
  return (
    <>
      {placeStars(phase, size.width, size.height).map((star) => (
        <Star key={star.key} star={star} still={still} />
      ))}
    </>
  );
}

interface StarProps {
  star: PlacedStar;
  still: boolean;
}

/** One star that fades between dim and bright. It animates opacity only. */
function Star({ star, still }: StarProps) {
  const opacity = useTwinkle({
    periodMs: star.periodMs,
    delayMs: star.delayMs,
    peak: star.peak,
    still,
  });
  return <StarDot left={star.left} top={star.top} size={star.size} opacity={opacity} />;
}

interface StarDotProps {
  left: number;
  top: number;
  size: number;
  opacity: Animated.Value;
}

function StarDot({ left, top, size, opacity }: StarDotProps) {
  return (
    // A plain Animated.View: Tamagui's animation driver cannot take a twinkling
    // opacity and crashes the night sky, as the sea bands below also avoid.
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
  night: boolean;
  storm: boolean;
  hour: HourlyConditions | undefined;
  colour: string;
}

/** The living sea bands along the bottom of the card, drifting unless motion is reduced. */
export function EiriSea({ hour, colour, night, storm }: EiriSeaProps) {
  const reduceMotion = useReduceMotion();
  const bands = driftingBands(hour);
  return (
    <YStack
      pointerEvents="none"
      position="absolute"
      left={0}
      right={0}
      bottom={0}
      height={SEA_BANDS_TALL}
      overflow="hidden"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="eiri-sea"
    >
      {bands.map((band) => (
        <DriftingBand
          key={band.offsetY}
          d={band.path}
          crest={band.crest}
          crestOpacity={band.crestOpacity}
          travel={band.travel}
          durationS={band.durationS}
          opacity={band.opacity}
          colour={colour}
          still={reduceMotion}
        />
      ))}
      <CoastLife hour={hour} night={night} storm={storm} still={reduceMotion} />
    </YStack>
  );
}

interface DriftingBandProps {
  d: string;
  crest: string;
  crestOpacity: number;
  travel: number;
  durationS: number;
  opacity: number;
  colour: string;
  still: boolean;
}

function DriftingBand({
  d,
  crest,
  crestOpacity,
  travel,
  durationS,
  opacity,
  colour,
  still,
}: DriftingBandProps) {
  const shift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) {
      shift.setValue(0);
      return undefined;
    }
    const drift = Animated.loop(
      Animated.timing(shift, {
        toValue: -travel,
        isInteraction: false,
        duration: durationS * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    drift.start();
    return () => drift.stop();
  }, [durationS, still, shift, travel]);
  return (
    <BandArt
      d={d}
      crest={crest}
      crestOpacity={crestOpacity}
      travel={travel}
      opacity={opacity}
      colour={colour}
      shift={shift}
    />
  );
}

interface BandArtProps extends Omit<DriftingBandProps, 'durationS' | 'still'> {
  shift: Animated.Value;
}

function BandArt({ d, crest, crestOpacity, travel, opacity, colour, shift }: BandArtProps) {
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        bottom: 0,
        width: travel * 2,
        height: SEA_BANDS_TALL,
        transform: [{ translateX: shift }],
      }}
    >
      <Svg
        width={travel * 2}
        height={SEA_BANDS_TALL}
        viewBox={`0 0 ${travel * 2} ${SEA_BAND_HEIGHT}`}
        preserveAspectRatio="none"
      >
        <Path d={d} fill={colour} opacity={opacity} />
        {crestOpacity > 0 ? (
          <Path d={crest} fill={SEA_CREST.colour} opacity={crestOpacity} />
        ) : null}
      </Svg>
    </Animated.View>
  );
}
