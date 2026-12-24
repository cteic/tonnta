import { useState } from 'react';

import { Pressable } from 'react-native';

import Svg, { Path } from 'react-native-svg';

import {
  daylightRangeLine,
  MAX_FORECAST_AGE_MS,
  nextTideAfter,
  selectedSurfDay,
  solarScene,
} from '@tonnta/data';
import type { TideEvent } from '@tonnta/types';
import { Text, useThemeName, XStack, YStack } from '@tonnta/ui';

import { baseThemeName, chartPalette } from '@/lib/chart-palette';
import type { SpotOutlook } from '@/lib/conditions';
import { usePinnedSkyClock } from '@/lib/e2e-clock';
import { formatDayName, formatHour } from '@/lib/format';
import { surfDayDetail, surfForecastAt, surfNotices } from '@/lib/surf-forecast';
import type { SurfDayDetail } from '@/lib/surf-forecast';
import { latestObservation } from '@/lib/use-buoy';
import type { BuoyState } from '@/lib/use-buoy';
import { useDaylightClock } from '@/lib/use-daylight-clock';

import { ConditionsChart } from './conditions-chart';
import { HourlyWaves } from './hourly-waves';
import { Body, Eyebrow } from './screen';
import { SurfHero } from './surf-hero';

const NO_TIDES: TideEvent[] = [];

interface NativeSurfForecastProps {
  outlook: SpotOutlook;
  refreshFailed: boolean;
  buoyState: BuoyState;
}

export function NativeSurfForecast({ outlook, refreshFailed, buoyState }: NativeSurfForecastProps) {
  const { spot } = outlook;
  const palette = chartPalette(baseThemeName(useThemeName()));
  const [selectedDate, setSelectedDate] = useState<string | undefined>();
  const clock = useDaylightClock(spot, outlook.forecastReadAt + MAX_FORECAST_AGE_MS);
  const skyClock = usePinnedSkyClock() ?? clock;
  const buoy = latestObservation(buoyState);
  const forecast = surfForecastAt(outlook.forecastHours, spot, outlook.forecastReadAt, clock);
  if (refreshFailed || forecast.status === 'stale') {
    return (
      <>
        {surfNotices({ refreshWarning: outlook.refreshWarning, forecast: [], now: clock }).map(
          (notice) => (
            <Body key={notice}>{notice}</Body>
          )
        )}
        <Body>The surf forecast is out of date. Waiting for updated data.</Body>
      </>
    );
  }

  const { current, dark, sunrise, firstLight, hours, days } = forecast;
  const active = selectedSurfDay(days, selectedDate);
  const scene = solarScene(new Date(skyClock), spot.latitude, spot.longitude);
  return (
    <>
      {surfNotices({
        refreshWarning: outlook.refreshWarning,
        forecast: outlook.forecastHours,
        now: clock,
        firstLight,
      }).map((notice) => (
        <Body key={notice}>{notice}</Body>
      ))}
      <SurfHero
        spot={spot}
        scene={scene}
        current={current}
        dark={dark}
        sunrise={sunrise}
        firstLight={firstLight}
        buoy={buoy}
        now={clock}
        nextTide={nextTideAfter(outlook.tides, clock)}
        loadedAt={outlook.forecastReadAt}
      />
      <HourlyWaves
        hours={outlook.forecastHours}
        tides={outlook.tideSeries ?? NO_TIDES}
        timezone={spot.timezone}
        now={clock}
        readAt={outlook.forecastReadAt}
      />
      <YStack gap="4">
        <Eyebrow>An tseachtain · The week ahead</Eyebrow>
        <Text fontFamily="body" fontSize="3" lineHeight="3" color="colorMuted">
          Peak wave estimates · Select a day for daylight hours.
        </Text>
        <XStack gap="2" flexWrap="wrap">
          {days.map((day) => {
            const dayName = formatDayName(`${day.date}T12:00:00Z`, spot.timezone);
            const waves =
              day.maxWaveHeightM === undefined
                ? 'Unavailable'
                : `${day.maxWaveHeightM.toFixed(1)} m`;
            const selected = day.date === active?.date;
            return (
              <Pressable
                key={day.date}
                style={{ flexGrow: 1, flexBasis: 80 }}
                accessibilityRole="button"
                accessibilityLabel={`${dayName}, highest waves ${waves}`}
                accessibilityHint={selected ? 'Hides this day' : 'Shows this day hour by hour'}
                accessibilityState={{
                  expanded: selected,
                  disabled: day.maxWaveHeightM === undefined,
                }}
                disabled={day.maxWaveHeightM === undefined}
                testID={`surf-day-${day.date}`}
                onPress={() => {
                  setSelectedDate(selected ? undefined : day.date);
                }}
              >
                <YStack
                  alignItems="center"
                  gap="2"
                  paddingVertical="5"
                  borderRadius="3"
                  borderWidth={2}
                  borderColor={selected ? 'accent' : 'transparent'}
                  backgroundColor="surfaceRaised"
                >
                  <Text fontFamily="body" fontSize="2" fontWeight="600" color="color">
                    {dayName}
                  </Text>
                  <Text fontFamily="display" fontSize="3" fontWeight="600" color="color">
                    {waves}
                  </Text>
                  <Svg
                    width="100%"
                    height={32}
                    viewBox="0 50 340 125"
                    preserveAspectRatio="none"
                    accessible={false}
                  >
                    {day.bands?.map((band) => (
                      <Path
                        key={band.opacity}
                        d={band.path}
                        fill={palette.wave}
                        opacity={band.opacity}
                      />
                    ))}
                  </Svg>
                </YStack>
              </Pressable>
            );
          })}
        </XStack>
        {active === undefined ? null : (
          <SurfDayPanel
            detail={surfDayDetail(outlook.forecastHours, spot, active.date, clock)}
            timezone={spot.timezone}
          />
        )}
      </YStack>
      <ConditionsChart spotId={spot.id} hours={hours} timezone={spot.timezone} />
    </>
  );
}

interface SurfDayPanelProps {
  detail: SurfDayDetail;
  timezone: string;
}

function SurfDayPanel({ detail, timezone }: SurfDayPanelProps) {
  const range = detail.range && daylightRangeLine(detail.range);
  const sun = [
    detail.sunrise === undefined ? undefined : `Sunrise ${formatHour(detail.sunrise, timezone)}`,
    detail.sunset === undefined ? undefined : `sunset ${formatHour(detail.sunset, timezone)}`,
  ]
    .filter((part) => part !== undefined)
    .join(' · ');
  return (
    <YStack
      testID="surf-day-detail"
      gap="3"
      padding="6"
      borderRadius="4"
      backgroundColor="surfaceRaised"
    >
      <Text
        accessibilityRole="header"
        fontFamily="display"
        fontSize="4"
        fontWeight="600"
        color="color"
      >
        {formatDayName(`${detail.date}T12:00:00Z`, timezone)}
      </Text>
      {sun === '' ? null : <Body muted>{sun}</Body>}
      {range && <Body muted>{range}</Body>}
      {detail.hours.length === 0 ? (
        <Body>No forecast for the full daylight hours left on this day.</Body>
      ) : (
        detail.hours.map((hour) => (
          <YStack
            key={hour.time}
            gap="1"
            accessible
            accessibilityLabel={`${formatHour(hour.time, timezone)}. ${hour.facts}`}
          >
            <Text fontFamily="body" fontSize="4" fontWeight="600" color="color">
              {formatHour(hour.time, timezone)}
            </Text>
            <Body muted>{hour.facts}</Body>
          </YStack>
        ))
      )}
      <Body muted>Only full daylight hours are listed.</Body>
    </YStack>
  );
}
