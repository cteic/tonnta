import { useEffect, useRef } from 'react';

import { Animated, Easing } from 'react-native';

import Svg, { Circle, Path } from 'react-native-svg';

import { BUOY_WATER, buoyMotion, coastArt } from '@tonnta/data';
import type { WaterMark } from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';
import { YStack } from '@tonnta/ui';

const rhythms = {
  buoy: { duration: 0, delay: 0, period: 0 },
  seal: { duration: 4100, delay: 6000, period: 32000 },
  porpoise: { duration: 1600, delay: 17000, period: 45000 },
};

type Kind = keyof typeof rhythms;

function useCycle(kind: Kind, still: boolean, cycle: number) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    progress.setValue(0);
    if (still) return undefined;
    const { delay, period } = rhythms[kind];
    const duration = kind === 'buoy' ? cycle : rhythms[kind].duration;
    if (!duration) return undefined;
    const motion = Animated.timing(progress, {
      duration,
      toValue: 1,
      useNativeDriver: true,
      easing: Easing.linear,
      isInteraction: false,
    });
    if (kind === 'buoy') {
      const loop = Animated.loop(motion);
      loop.start();
      return () => loop.stop();
    }
    let timer: ReturnType<typeof setTimeout>;
    function appear() {
      motion.reset();
      motion.start();
      timer = setTimeout(appear, period);
    }
    timer = setTimeout(appear, delay);
    return () => {
      clearTimeout(timer);
      motion.stop();
    };
  }, [kind, still, progress, cycle]);
  return progress;
}

function movement(
  kind: Kind,
  progress: Animated.Value,
  { lift, tilt }: ReturnType<typeof buoyMotion>
) {
  if (kind === 'buoy') {
    const inputRange = [0, 0.25, 0.5, 0.75, 1];
    return [
      { translateY: progress.interpolate({ inputRange, outputRange: [0, -lift, 0, lift, 0] }) },
      {
        rotate: progress.interpolate({
          inputRange,
          outputRange: [-tilt + 'deg', '0deg', tilt + 'deg', '0deg', -tilt + 'deg'],
        }),
      },
    ];
  }
  if (kind === 'seal') {
    const inputRange = [0, 0.2, 0.35, 0.6, 0.8, 1];
    return [
      { translateY: progress.interpolate({ inputRange, outputRange: [38, 1, 4, 0, 3, 38] }) },
      {
        rotate: progress.interpolate({
          inputRange,
          outputRange: ['0deg', '0deg', '-7deg', '6deg', '0deg', '0deg'],
        }),
      },
    ];
  }
  return [
    { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-72, 72] }) },
    {
      translateY: progress.interpolate({
        inputRange: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1],
        outputRange: [36, 0, -26, -42, -47, -42, -26, 0, 36],
      }),
    },
    {
      rotate: progress.interpolate({
        inputRange: [0, 0.25, 0.5, 0.75, 1],
        outputRange: ['-65deg', '-48deg', '0deg', '48deg', '65deg'],
      }),
    },
  ];
}

interface CoastLifeProps {
  hour: HourlyConditions | undefined;
  night: boolean;
  still: boolean;
  storm: boolean;
}

interface FigureProps {
  hour?: HourlyConditions | undefined;
  kind: Kind;
  night: boolean;
  still: boolean;
}

const positions = { buoy: '75%', seal: '24%', porpoise: '45%' } satisfies Record<
  Kind,
  `${number}%`
>;

function Figure({ kind, night, still, hour }: FigureProps) {
  const motion = buoyMotion(hour);
  const progress = useCycle(kind, still, motion.duration);
  return <FigureArt kind={kind} night={night} transform={movement(kind, progress, motion)} />;
}

interface FigureArtProps {
  kind: Kind;
  night: boolean;
  transform: ReturnType<typeof movement>;
}

function FigureArt({ kind, night, transform }: FigureArtProps) {
  return (
    <Animated.View
      testID={`coast-${kind}`}
      style={{
        position: 'absolute',
        left: positions[kind],
        marginLeft: -32,
        bottom: -48,
        transform,
      }}
    >
      <Svg width={64} height={96} viewBox="-32 -48 64 96">
        {night && kind === 'buoy' ? (
          <>
            <Circle cy={-36} r={12} fill="#ffda74" opacity={0.13} />
            <Circle cy={-36} r={7} fill="#ffda74" opacity={0.25} />
          </>
        ) : null}
        {coastArt(kind, night).map(({ d, fill }) => (
          <Path key={d} d={d} fill={fill} />
        ))}
      </Svg>
    </Animated.View>
  );
}

export function CoastLife({ hour, night, still, storm }: CoastLifeProps) {
  return (
    <>
      <WaterMarks marks={BUOY_WATER.slice(0, 1)} />
      <YStack position="absolute" left={0} right={0} bottom={35} height={94} overflow="hidden">
        <Figure hour={hour} kind="buoy" night={night} still={still} />
        {still || storm ? null : (
          <>
            <Figure kind="seal" night={night} still={still} />
            <Figure kind="porpoise" night={night} still={still} />
          </>
        )}
      </YStack>
      <WaterMarks marks={BUOY_WATER.slice(1)} />
    </>
  );
}

/** Drawn outside the waterline's clip, which hides whatever dips under the surface. */
function WaterMarks({ marks }: { marks: WaterMark[] }) {
  return (
    <YStack position="absolute" left="75%" marginLeft={-32} bottom={35 - 48}>
      <Svg width={64} height={96} viewBox="-32 -48 64 96">
        {marks.map(({ d, fill, opacity }) => (
          <Path key={d} d={d} fill={fill} opacity={opacity} />
        ))}
      </Svg>
    </YStack>
  );
}
