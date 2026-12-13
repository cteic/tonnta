import {
  currentHourOf,
  headlineFor,
  isForecastFresh,
  MAX_FORECAST_AGE_MS,
  MAX_WATER_QUALITY_AGE_MS,
  waterQualityMessage,
} from '@tonnta/data';

import type { SpotOutlook } from '@/lib/conditions';
import { swimOutlookAt } from '@/lib/conditions';
import { useDaylightClock } from '@/lib/use-daylight-clock';

import { DarkHero } from './dark-hero';
import { Body } from './screen';
import { SwimView } from './swim-view';

interface OutlookViewProps {
  outlook: SpotOutlook;
}

/** The swim outlook. Surf uses `NativeSurfForecast` on every platform. */
export function OutlookView({ outlook }: OutlookViewProps) {
  const { spot } = outlook;
  const clock = useDaylightClock(
    spot,
    outlook.loadedAt + MAX_FORECAST_AGE_MS,
    outlook.waterQualityCheck?.status === 'checked'
      ? outlook.waterQualityCheck.checkedAt + MAX_WATER_QUALITY_AGE_MS
      : undefined
  );
  const headline = headlineFor(outlook.forecastHours, spot, clock);
  const { swimFirstLight, swimNow, swimWindows, waterQualityStatus } = swimOutlookAt(
    outlook,
    clock
  );
  const currentHour = currentHourOf(outlook.forecastHours, clock);
  const refreshNotice =
    outlook.refreshWarning !== undefined ? <Body>{outlook.refreshWarning}</Body> : null;
  if (!isForecastFresh(outlook.loadedAt, clock) || headline.kind === 'none')
    return (
      <>
        {refreshNotice}
        <Body>The current forecast is unavailable. Refresh before heading out.</Body>
        <Body>{waterQualityMessage(waterQualityStatus)}</Body>
      </>
    );
  const dark =
    headline.kind === 'dark' ? (
      <DarkHero
        spot={spot}
        mode="swim"
        sunrise={headline.sunrise}
        firstLightTime={headline.firstLight?.hour.time}
        swim={swimFirstLight}
      />
    ) : null;

  return (
    <>
      {refreshNotice}
      {dark}
      <SwimView
        spot={spot}
        swim={swimNow}
        hour={currentHour}
        waterQuality={outlook.waterQuality}
        waterQualityStatus={waterQualityStatus}
        windows={swimWindows}
        showHero={dark === null}
      />
    </>
  );
}
