import { useEffect, useState } from 'react';

import { AccessibilityInfo, AppState } from 'react-native';

/** True while the device asks for reduced motion. */
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(true);
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    let pending = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (pending) setReduceMotion(value);
      })
      .catch(() => undefined);
    const state = AppState.addEventListener('change', (next) => setActive(next === 'active'));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      pending = false;
      setReduceMotion(value);
    });
    return () => {
      pending = false;
      state.remove();
      subscription.remove();
    };
  }, []);
  return reduceMotion || !active;
}
