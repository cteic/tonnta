import { MAX_FORECAST_AGE_MS, firstLightLabel, solarScene } from '@tonnta/data';
import { Text, XStack, YStack, colors } from '@tonnta/ui';

import type { SpotOutlook } from '@/lib/conditions';
import { formatDayName, formatHour } from '@/lib/format';
import {
  SURF_RATING_GUIDANCE,
  surfConditionsLine,
  surfForecastAt,
  surfHeadlineFacts,
  surfRating,
} from '@/lib/surf-forecast';
import { useDaylightClock } from '@/lib/use-daylight-clock';

import { ConditionsChart } from './conditions-chart';
import { EiriSea, EiriSky, SEA_BANDS_TALL, WATER_TEXT, WATER_TEXT_MUTED } from './eiri-sky';
import { Body, Eyebrow } from './screen';

/** Room under the words for a sun or moon sitting on the horizon. */
const SKY_CLEARANCE = 118;

interface NativeSurfForecastProps {
  outlook: SpotOutlook;
  refreshFailed: boolean;
}

export function NativeSurfForecast({ outlook, refreshFailed }: NativeSurfForecastProps) {
  const { spot } = outlook;
  const clock = useDaylightClock(spot, outlook.loadedAt + MAX_FORECAST_AGE_MS);
  const forecast = surfForecastAt(outlook.forecastHours, spot, outlook.loadedAt, clock);
  if (refreshFailed || forecast.status === 'stale') {
    return <Body>The surf forecast is out of date. Waiting for updated data.</Body>;
  }

  const { current, dark, sunrise, firstLight, hours, days } = forecast;
  const rating = current === undefined || dark ? undefined : surfRating(current, spot);
  const firstLightRating = firstLight === undefined ? undefined : surfRating(firstLight, spot);
  const scene = solarScene(new Date(clock), spot.latitude, spot.longitude);
  return (
    <>
      <YStack
        borderRadius="$6"
        overflow="hidden"
        backgroundColor={scene.water}
        testID="surf-hero"
        accessibilityLabel={`Surf hero, ${scene.phase} sky`}
      >
        <YStack gap="$4" padding="$10" paddingBottom={SKY_CLEARANCE}>
          <EiriSky scene={scene} />
          <Text
            accessibilityRole="header"
            testID="surf-forecast-heading"
            fontFamily="$body"
            fontSize="$3"
            fontWeight="600"
            letterSpacing={1}
            textTransform="uppercase"
            color={scene.textMuted}
          >
            Surf forecast · now
          </Text>
          {rating === undefined ? null : (
            <YStack gap="$2" accessible accessibilityLabel={`${rating.headline}. ${rating.reason}`}>
              <Text
                testID="surf-rating"
                fontFamily="$display"
                fontSize="$7"
                fontWeight="700"
                letterSpacing={-1}
                color={scene.text}
              >
                {rating.quality}
              </Text>
              <Body color={scene.text}>{rating.reason}</Body>
            </YStack>
          )}
          {dark ? (
            <Body color={scene.text}>
              {sunrise === undefined
                ? 'It is dark. Sunrise time unavailable.'
                : `It is dark. Sunrise at ${formatHour(sunrise, spot.timezone)}.`}
            </Body>
          ) : null}
        </YStack>
        <YStack gap="$4" padding="$10" paddingBottom={SEA_BANDS_TALL}>
          <EiriSea hour={current} colour={colors.seaMarginal} />
          {current === undefined ? (
            <Body color={WATER_TEXT}>Forecast unavailable for the current hour.</Body>
          ) : (
            <XStack
              gap="$5"
              flexWrap="wrap"
              accessible
              accessibilityLabel={surfConditionsLine(current)}
            >
              {surfHeadlineFacts(current).map((fact) => (
                <YStack key={fact.label} gap="$1" minWidth={90}>
                  <Eyebrow color={WATER_TEXT_MUTED}>{fact.label}</Eyebrow>
                  <Text fontFamily="$display" fontSize="$6" fontWeight="600" color={WATER_TEXT}>
                    {fact.value}
                  </Text>
                  {fact.detail === undefined ? null : (
                    <Text fontFamily="$body" fontSize="$4" fontWeight="600" color={WATER_TEXT}>
                      {fact.detail}
                    </Text>
                  )}
                </YStack>
              ))}
            </XStack>
          )}
          {dark ? (
            <YStack gap="$2">
              <Eyebrow color={WATER_TEXT_MUTED}>
                {firstLight === undefined
                  ? 'First light'
                  : `First light · ${firstLightLabel(firstLight.time, sunrise, spot.timezone)}`}
              </Eyebrow>
              <Body color={WATER_TEXT_MUTED}>
                {firstLightRating === undefined
                  ? 'First-light forecast unavailable.'
                  : `${firstLightRating.headline}. ${firstLightRating.reason}`}
              </Body>
            </YStack>
          ) : null}
          {rating === undefined && firstLightRating === undefined ? null : (
            <YStack testID="surf-rating-guidance">
              <Body color={WATER_TEXT}>{SURF_RATING_GUIDANCE}</Body>
            </YStack>
          )}
          <Body color={WATER_TEXT_MUTED}>
            {`Regional wave and wind estimates from Open-Meteo. Checked at ${formatHour(new Date(outlook.loadedAt).toISOString(), spot.timezone)}.`}
          </Body>
        </YStack>
      </YStack>
      <ConditionsChart mode="surf" spotId={spot.id} hours={hours} timezone={spot.timezone} />
      <YStack gap="$4">
        <Eyebrow>Seven days</Eyebrow>
        <Body muted>Highest available wave estimates</Body>
        <XStack gap="$2" flexWrap="wrap">
          {days.map((day) => (
            <YStack
              key={day.date}
              flex={1}
              minWidth={80}
              alignItems="center"
              gap="$2"
              paddingVertical="$5"
              borderRadius="$3"
              backgroundColor="$surfaceRaised"
            >
              <Text fontFamily="$body" fontSize="$2" fontWeight="600" color="$color">
                {formatDayName(`${day.date}T12:00:00Z`, spot.timezone)}
              </Text>
              <Text fontFamily="$display" fontSize="$3" fontWeight="600" color="$color">
                {day.maxWaveHeightM === undefined
                  ? 'Unavailable'
                  : `${day.maxWaveHeightM.toFixed(1)} m`}
              </Text>
            </YStack>
          ))}
        </XStack>
      </YStack>
    </>
  );
}
