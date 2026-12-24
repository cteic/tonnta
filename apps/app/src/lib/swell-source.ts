import { sampleSwellSource } from '@tonnta/feature-map-swell';
import type { SwellSource } from '@tonnta/feature-map-swell';

/** The app cannot read the published frame images yet, so only end-to-end builds have a run. */
export function appSwellSource(e2eBuild: boolean): SwellSource | undefined {
  return e2eBuild ? sampleSwellSource() : undefined;
}
