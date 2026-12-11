import { useEffect, useState } from 'react';

import { AppState } from 'react-native';

export function useForegroundNow(intervalMs: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => {
      setNow(Date.now());
    };
    const timer = setInterval(update, intervalMs);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') update();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [intervalMs]);
  return now;
}
