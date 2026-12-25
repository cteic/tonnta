import {
  applySwimWaterQuality,
  assessHour,
  assessSwimHour,
  currentHourOf,
  DEFAULT_SPOT_ID,
  fetchBuoyObservation,
  fetchHourlyConditions,
  fetchTideEvents,
  fetchWaterQualityAlert,
  findSwimWindows,
  getSpot,
  getWaterQualityStatus,
  headlineFor,
  isWaterQualityUnknown,
  summarizeDayFacts,
  TIDE_SERIES_DAYS,
  TIDE_SERIES_PAST_HOURS,
  upcomingTides,
  waterQualityMessage,
} from '@tonnta/data';
import type { Headline, HourlyConditionsOptions, SwimWindow } from '@tonnta/data';
import type {
  Board,
  BuoyObservation,
  DayFacts,
  HourlyConditions,
  Spot,
  SwimVerdictResult,
  TideEvent,
  WaterQualityAlert,
  WaterQualityCheck,
  WaterQualityStatus,
} from '@tonnta/types';

import { recordReadTimes } from './read-time';

/**
 * Server-side data assembly for the home screen. Upstream calls are cached
 * via Next's fetch cache; a worker-side KV proxy takes over at scale
 * (tracked on the issues board).
 */

const FORECAST_REVALIDATE_S = 900; // 15 min — model updates are 6-hourly
const LIVE_REVALIDATE_S = 600; // 10 min — buoy reports hourly
const HOUR_MS = 60 * 60 * 1000;

async function loadWaterQuality(
  spot: Spot
): Promise<{ alert?: WaterQualityAlert; check: WaterQualityCheck }> {
  if (spot.epaBeachId === undefined) return { check: { status: 'unmapped' } };
  try {
    // A cached or stale-while-revalidated result must not acquire a new check time.
    const alert = await fetchWaterQualityAlert(spot.epaBeachId, (input, init) =>
      fetch(input, { ...init, cache: 'no-store' })
    );
    const check: WaterQualityCheck = { status: 'checked', checkedAt: Date.now() };
    return alert === undefined ? { check } : { alert, check };
  } catch {
    return { check: { status: 'unavailable', attemptedAt: Date.now() } };
  }
}

function cachedFetch(revalidateS: number): typeof fetch {
  return (input, init) => fetch(input, { ...init, next: { revalidate: revalidateS } });
}

export interface SpotConditions {
  evaluatedAt?: number;
  spot: Spot;
  /** When the sources were last checked by this screen. */
  loadedAt: number;
  /**
   * When the forecast hours were read from Open-Meteo. A cached answer keeps
   * the time it was first read. Absent when the source gave no time.
   */
  forecastReadAt?: number;
  /**
   * Whether a forecast hour covers the hour in progress. 'unknown' when the
   * source failed or has no current hour: never a default reading.
   */
  forecastStatus: 'current' | 'unknown';
  /** Board tag for the hour in progress. Absent when unknown or the engine picks none. */
  board?: Board;
  /** What the hero leads with: the verdict in daylight, sunrise and first light after dark. */
  headline: Headline;
  /** After dark, the swim verdict for the first light hour. */
  swimFirstLight?: SwimVerdictResult;
  currentHour?: HourlyConditions;
  /** Plain per-day facts for the surf site's week strip: ranges, no verdict. */
  dayFacts: DayFacts[];
  hours: HourlyConditions[];
  tides: TideEvent[];
  /** A longer run of tides for the hourly strip, from before now to a week ahead. */
  tideSeries?: TideEvent[];
  buoy?: BuoyObservation;
  /** Snámh mode: swim verdict for the same current hour. */
  swimNow: SwimVerdictResult;
  /** Upcoming swimmable windows, high-tide windows first. */
  swimWindows: SwimWindow[];
  waterQuality?: WaterQualityAlert;
  /** Retrieval outcome, distinct from a water-quality measurement. */
  waterQualityCheck?: WaterQualityCheck;
  waterQualityStatus?: WaterQualityStatus;
  /** Set when a source failed and the screen is degraded. */
  warnings: string[];
}

/** The swim-verdict fields, which stay on the server: no surf screen shows them. */
type SwimVerdictField = 'swimNow' | 'swimWindows' | 'swimFirstLight';

/**
 * What the surf page receives. Everything here is serialised into the page
 * HTML, so it carries facts only: no swim verdict, reason or window.
 */
export type PublicSpotConditions = Omit<SpotConditions, SwimVerdictField>;

/** Drop the swim-verdict fields before conditions cross to the client. */
export function toPublicConditions(conditions: SpotConditions): PublicSpotConditions {
  const page: PublicSpotConditions & Partial<Pick<SpotConditions, SwimVerdictField>> = {
    ...conditions,
  };
  delete page.swimNow;
  delete page.swimWindows;
  delete page.swimFirstLight;
  return page;
}

export async function loadSpotConditions(
  spotId: string = DEFAULT_SPOT_ID,
  { includeSwells = false }: HourlyConditionsOptions = {}
): Promise<SpotConditions> {
  const spot = getSpot(spotId);
  if (spot === undefined) {
    throw new Error(`Unknown spot: ${spotId}`);
  }

  const warnings: string[] = [];
  const forecastReads = recordReadTimes(cachedFetch(FORECAST_REVALIDATE_S));

  const [hoursResult, tidesResult, buoyResult, waterQualityResult] = await Promise.allSettled([
    fetchHourlyConditions(spot, forecastReads.fetch, { includeSwells }),
    spot.tideStationId !== undefined
      ? fetchTideEvents(
          spot.tideStationId,
          TIDE_SERIES_DAYS,
          cachedFetch(FORECAST_REVALIDATE_S),
          TIDE_SERIES_PAST_HOURS
        )
      : Promise.resolve([]),
    spot.buoyStationId !== undefined
      ? fetchBuoyObservation(spot.buoyStationId, cachedFetch(LIVE_REVALIDATE_S))
      : Promise.resolve(undefined),
    loadWaterQuality(spot),
  ]);

  const hours = hoursResult.status === 'fulfilled' ? hoursResult.value : [];
  if (hoursResult.status === 'rejected') {
    warnings.push('The wave forecast is unavailable right now. Showing what we have.');
  }
  const tideSeries = tidesResult.status === 'fulfilled' ? tidesResult.value : [];
  if (tidesResult.status === 'rejected') {
    warnings.push('Tide times are unavailable right now.');
  }
  const buoy = buoyResult.status === 'fulfilled' ? buoyResult.value : undefined;
  // A failed fetch and a buoy with no reading in its window read the same to a surfer.
  if (spot.buoyStationId !== undefined && buoy === undefined) {
    warnings.push("The buoy hasn't reported — forecast only.");
  }

  const waterQuality =
    waterQualityResult.status === 'fulfilled' ? waterQualityResult.value.alert : undefined;
  const nowMs = Date.now();
  const tides = upcomingTides(tideSeries, nowMs);
  const waterQualityCheck: WaterQualityCheck =
    waterQualityResult.status === 'fulfilled'
      ? waterQualityResult.value.check
      : { status: 'unavailable', attemptedAt: nowMs };
  const waterQualityStatus = getWaterQualityStatus(waterQualityCheck, waterQuality, nowMs);
  if (waterQualityStatus === 'unavailable' || waterQualityStatus === 'unmapped') {
    warnings.push(waterQualityMessage(waterQualityStatus));
  }

  const nearest = currentHourOf(hours, nowMs);
  const currentHour =
    nearest !== undefined &&
    Date.parse(nearest.time) <= nowMs &&
    Date.parse(nearest.time) + HOUR_MS > nowMs
      ? nearest
      : undefined;
  const headline = headlineFor(hours, spot, nowMs);
  const board = currentHour === undefined ? undefined : assessHour(currentHour, spot).board;
  const swimNow: SwimVerdictResult = applySwimWaterQuality(
    currentHour !== undefined
      ? assessSwimHour(currentHour, tides)
      : { verdict: 'no', reason: 'No forecast data. Check back shortly.', nearHighTide: false },
    waterQuality,
    waterQualityStatus
  );

  const result: SpotConditions = {
    spot,
    loadedAt: nowMs,
    forecastStatus: currentHour === undefined ? 'unknown' : 'current',
    headline,
    dayFacts: summarizeDayFacts(hours, spot),
    hours,
    tides,
    tideSeries,
    swimNow,
    waterQualityCheck,
    waterQualityStatus,
    swimWindows:
      isWaterQualityUnknown(waterQualityStatus) || waterQualityStatus === 'restricted'
        ? []
        : findSwimWindows(hours, tides, spot, nowMs).slice(0, 3),
    warnings,
  };
  const forecastReadAt =
    hoursResult.status === 'fulfilled' ? forecastReads.readAt(nowMs) : undefined;
  if (forecastReadAt !== undefined) {
    result.forecastReadAt = forecastReadAt;
  }
  if (currentHour !== undefined) {
    result.currentHour = currentHour;
  }
  if (headline.kind === 'dark' && headline.firstLight !== undefined) {
    result.swimFirstLight = applySwimWaterQuality(
      assessSwimHour(headline.firstLight.hour, tides),
      waterQuality,
      waterQualityStatus
    );
  }
  if (board !== undefined) {
    result.board = board;
  }
  if (buoy !== undefined) {
    result.buoy = buoy;
  }
  if (waterQuality !== undefined) {
    result.waterQuality = waterQuality;
  }
  return result;
}
