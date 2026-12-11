import { useEffect, useState } from 'react';

import { AppState } from 'react-native';

export function useForegroundNow(intervalMs: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      setNow(Date.now());
    };
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const start = () => {
      stop();
      update();
      timer = setInterval(update, intervalMs);
    };
    if (AppState.currentState === 'active') start();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') start();
      else stop();
    });
    return () => {
      stop();
      subscription.remove();
    };
  }, [intervalMs]);
  return now;
}
