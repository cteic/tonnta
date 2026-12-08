import { useEffect, useRef } from 'react';

import { Animated, Easing } from 'react-native';

import { twinkleLevels } from './eiri-stars';

interface TwinkleOptions {
  periodMs: number;
  delayMs: number;
  peak: number;
  still: boolean;
}

/** An opacity that fades between dim and bright, or holds steady when `still`. */
export function useTwinkle({ periodMs, delayMs, peak, still }: TwinkleOptions): Animated.Value {
  const levels = twinkleLevels(peak);
  const opacity = useRef(new Animated.Value(levels.rest)).current;
  useEffect(() => {
    const { rest, bright, dim } = twinkleLevels(peak);
    if (still) {
      opacity.setValue(rest);
      return undefined;
    }
    const half = periodMs / 2;
    const twinkle = Animated.sequence([
      Animated.delay(delayMs),
      Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, {
            toValue: bright,
            duration: half,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: dim,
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
  return opacity;
}
