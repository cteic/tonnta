export { SPOTS, DEFAULT_SPOT_ID, getSpot } from './spots';
export {
  FACTS_ONLY_REASON,
  SURF_VERDICT_ENGINE_VERSION,
  assessHour,
  classifyWind,
  spotThresholds,
} from './verdict';
export type { VerdictThresholds } from './verdict';
export { currentHourOf } from './current-hour';
export { isDaylight, isDaylightHour, sunTimes } from './daylight';
export { firstLightLabel, headlineFor } from './headline';
export type { Headline } from './headline';
export { formatDayName, formatHour, formatHourRange } from './time-format';
export { forecastWeather, THUNDERSTORM_REASON, isThunderstorm, seaTempBand } from './weather';
export {
  BUOY_WATER,
  CLOUD_FADE_FROM,
  cloudBanks,
  cloudColour,
  coastArt,
  skyVeil,
} from './coast-art';
export type { VeilStop, WaterMark } from './coast-art';
export { discForSky, nextDiscClock, skyClockFor, skyFromUrl } from './sky-clock';
export type { ForecastWeather, SeaTemp, SeaTempBand } from './weather';
export type { SunTimes } from './daylight';
export { seaStateFor } from './sea-state';
export {
  BOARD_LABEL,
  UNKNOWN,
  WIND_STATE_LABEL,
  WIND_STATE_SHORT,
  boardTag,
  compassPoint,
  dayFactsText,
  daylightRangeLine,
  surfChips,
  buoyChip,
  tideChip,
  nextTideAfter,
  TIDE_SERIES_DAYS,
  TIDE_SERIES_PAST_HOURS,
  upcomingTides,
  surfFactsLine,
  surfHourFacts,
} from './surf-facts';
export type { DayFactsText, SurfChip, SurfHourFacts } from './surf-facts';
export { firstLightHeading, nightWords } from './night-words';
export type { NightWords } from './night-words';
export {
  buoyMotion,
  driftingBands,
  COAST_HEIGHT,
  SEA_CREST,
  seaCrestPath,
  SEA_BAND_DRIFT,
  SEA_BAND_HEIGHT,
  seaBandPath,
  seaBands,
} from './sea-bands';
export type { SeaBand } from './sea-bands';
export {
  DISC_DIAMETER_PX,
  discLiftPx,
  discTopPx,
  HORIZON_FADE_PX,
  moonDrawn,
  skyAboveHorizon,
  skyTextBackdrop,
  solarScene,
  sunPosition,
} from './solar';
export type { SkyPhase, SkyStop, SolarScene } from './solar';
export {
  MOON_CRATERS,
  SYNODIC_MONTH_DAYS,
  moonCraterCircles,
  moonLitFraction,
  moonLitPath,
  moonLitShape,
  moonPhase,
  moonPhaseLabel,
} from './lunar';
export type { MoonCrater, MoonLitShape, MoonPhase, MoonPhaseName } from './lunar';
export type { SeaState, SeaStateWord } from './sea-state';
export { nextGoodWindow, summarizeDayFacts } from './summary';
export type { GoodWindow } from './summary';
export {
  DEFAULT_SWIM_THRESHOLDS,
  applyWaterQuality,
  assessSwimHour,
  findSwimWindows,
  highTideNear,
  isNearHighTide,
} from './swim';
export type { SwimThresholds, SwimWindow } from './swim';
export {
  fetchBathingWaterStatus,
  fetchWaterQualityAlert,
  findBeachAlert,
  parseBathingWaterStatus,
} from './sources/epa-bathing';
export {
  fetchBeachSea,
  fetchBeachWeather,
  parseBeachSea,
  parseBeachWeather,
  rainLast48h,
} from './sources/open-meteo-beach';
export {
  BATHING_SEASON,
  BATHING_WATERS,
  bathingSeasonOn,
  bathingWaterSlugForSpot,
  bathingWatersByCounty,
  getBathingWater,
} from './bathing-waters';
export type { BathingSeasonState } from './bathing-waters';
export { irishGridToWgs84 } from './irish-grid';
export { fetchHourlyConditions } from './sources/open-meteo';
export type { HourlyConditionsOptions } from './sources/open-meteo';
export {
  FORECAST_PROXY_TIMEOUT_MS,
  fetchForecastFromWorker,
  forecastReadAt,
  parseForecastPayload,
  parseHourlyConditions,
} from './sources/forecast-proxy';
export type { ForecastPayload, WorkerForecast } from './sources/forecast-proxy';
export { fetchBuoyObservation, fetchTideEvents, fetchTideGaugeReadings } from './sources/erddap';
export { SLACK_THRESHOLD_M, readingsAfter, tideTrend } from './tide-gauge';
export { isRecord, isNumberArray, isStringArray, asFiniteNumber } from './guards';

export { BUOY_STALE_AFTER_MS, isForecastFresh, MAX_FORECAST_AGE_MS } from './freshness';

export {
  MAX_WATER_QUALITY_AGE_MS,
  applySwimWaterQuality,
  getWaterQualityStatus,
  isWaterQualityUnknown,
  waterQualityMessage,
} from './water-quality';
export {
  CONDITIONS_SCHEMA_VERSION,
  CONDITIONS_TIMELINE_HOURS,
  buildConditionsTimeline,
  isConditionsTimeline,
  isHourConditions,
  toHourConditions,
} from './conditions-timeline';
export type { ConditionsTimeline, HourConditions } from './conditions-timeline';
export * from './surf-forecast';
export * from './chart-geometry';
export { placeStars, twinkleLevels } from './eiri-stars';
export type { PlacedStar, TwinkleLevels } from './eiri-stars';
export { beachLandmark } from './beach-landmark';
export { groupBreaks, IRELAND_MAP_BOX, irelandCoast, mapPoint, searchBreaks } from './ireland-map';
export type { MapBreak } from './ireland-map';
export { estimateWaveEnergyKj } from './wave-energy';
export { buildTideCurve, tideLevelAt, tideTrendAt } from './tide-curve';
export type { TideCurve, TideMark } from './tide-curve';
