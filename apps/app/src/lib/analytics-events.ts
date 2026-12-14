import type { SpotOutlook } from './conditions';

/**
 * Every event the app sends, with its properties, and the functions that
 * build them. Kept free of the SDK so the shapes are tested on their own.
 */
export interface AnalyticsEvents {
  outlook_viewed: { spot: string };
  chart_scrubbed: { spot: string; hours_ahead: number };
}

export function outlookViewed(outlook: SpotOutlook): AnalyticsEvents['outlook_viewed'] {
  return { spot: outlook.spot.id };
}
