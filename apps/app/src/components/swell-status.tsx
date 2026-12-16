import { useEffect } from 'react';

import { AccessibilityInfo, View } from 'react-native';

import { Body } from './screen';

export const SWELL_UNAVAILABLE = 'The swell layer could not be loaded.';

interface SwellStatusProps {
  unavailable: boolean;
}

/**
 * Says when the swell layer failed. The live region stays mounted so Android
 * reads the change, and iOS, which has no live regions, is told directly.
 */
export function SwellStatus({ unavailable }: SwellStatusProps) {
  useEffect(() => {
    if (unavailable) AccessibilityInfo.announceForAccessibility(SWELL_UNAVAILABLE);
  }, [unavailable]);
  return (
    <View accessibilityLiveRegion="polite" testID="swell-status">
      {unavailable ? <Body>{SWELL_UNAVAILABLE}</Body> : null}
    </View>
  );
}
