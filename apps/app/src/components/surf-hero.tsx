import { Linking, Pressable } from 'react-native';

import {
  assessHour,
  boardTag,
  buoyChip,
  discTopPx,
  firstLightHeading,
  firstLightLabel,
  forecastWeather,
  moonPhaseLabel,
  nightWords,
  surfChips,
  surfFactsLine,
  surfHourFacts,
  tideChip,
} from '@tonnta/data';
import type { SolarScene, SurfChip } from '@tonnta/data';
import type { BuoyObservation, HourlyConditions, Spot, TideEvent } from '@tonnta/types';
import { colors, Text, XStack, YStack } from '@tonnta/ui';

import { formatHour } from '@/lib/format';
import { OPEN_METEO_CREDIT_LINKS } from '@/lib/open-meteo-credit';

import { EiriSea, EiriSky, SEA_BANDS_TALL, WATER_TEXT, WATER_TEXT_MUTED } from './eiri-sky';

/**
 * Regional forecast measurements by day and a plain board tag, with the
 * first-light facts after dark. No verdict, sea-state rating or advice.
 */

/** Least room under the words, for a sun or moon sitting on the horizon. */
const SKY_CLEARANCE = 70;

/** Gap kept between the top of the disc and the words above it. */
const DISC_GAP = 12;

/** The website's warm eyebrow over the wave height. */
const EYEBROW_WARM = '#FFE0AA';

interface SurfHeroProps {
  spot: Spot;
  scene: SolarScene;
  current: HourlyConditions | undefined;
  dark: boolean;
  sunrise: string | undefined;
  firstLight: HourlyConditions | undefined;
  buoy: BuoyObservation | undefined;
  now: number;
  nextTide: TideEvent | undefined;
  loadedAt: number;
}

export function SurfHero({
  spot,
  scene,
  current,
  dark,
  sunrise,
  firstLight,
  buoy,
  now,
  nextTide,
  loadedAt,
}: SurfHeroProps) {
  const weather = forecastWeather(current?.weatherCode);
  return (
    <YStack
      borderRadius="$6"
      overflow="hidden"
      backgroundColor={scene.water}
      testID={dark ? 'dark-hero' : 'surf-hero'}
    >
      <YStack
        gap="$2"
        paddingHorizontal="$6"
        paddingTop="$5"
        paddingBottom={Math.max(SKY_CLEARANCE, discTopPx(scene) + DISC_GAP)}
      >
        <EiriSky spotId={spot.id} scene={scene} sky={weather?.sky} />
        {dark ? (
          <NightWords spot={spot} sunrise={sunrise} firstLight={firstLight} scene={scene} />
        ) : (
          <DayWords spot={spot} hour={current} scene={scene} />
        )}
        {weather === undefined ? null : (
          <Text
            testID="forecast-weather"
            fontFamily="$body"
            fontSize={14}
            lineHeight={20}
            color={scene.text}
            textAlign="center"
          >{`Forecast · ${weather.label}`}</Text>
        )}
        {scene.disc === 'moon' ? (
          <Text
            testID="moon-phase"
            marginTop="$5"
            fontFamily="$body"
            fontSize={13}
            lineHeight={18}
            color={scene.textMuted}
            textAlign="center"
          >
            {moonPhaseLabel(scene.moon)}
          </Text>
        ) : null}
      </YStack>
      <YStack gap="$4" padding="$6" paddingBottom={SEA_BANDS_TALL}>
        <EiriSea
          night={scene.disc === 'moon'}
          storm={weather?.sky === 'storm'}
          hour={current}
          colour={colors.seaMarginal}
        />
        {dark || current === undefined ? null : (
          <WaterFacts
            hour={current}
            extraChips={[buoyChip(buoy, now), tideChip(nextTide, spot.timezone)]}
          />
        )}
        <ForecastSource spot={spot} loadedAt={loadedAt} />
      </YStack>
    </YStack>
  );
}

interface ForecastSourceProps {
  spot: Spot;
  loadedAt: number;
}

/** One line on the water: what the numbers are, when they were read and whose they are. */
function ForecastSource({ spot, loadedAt }: ForecastSourceProps) {
  return (
    <XStack alignItems="center" justifyContent="center" flexWrap="wrap" columnGap="$3">
      <Text fontFamily="$body" fontSize="$2" lineHeight="$2" color={WATER_TEXT_MUTED}>
        {`Regional estimates · checked ${formatHour(new Date(loadedAt).toISOString(), spot.timezone)} ·`}
      </Text>
      {OPEN_METEO_CREDIT_LINKS.map((link) => (
        <Pressable
          key={link.testID}
          accessibilityRole="link"
          accessibilityHint="Opens in your browser"
          testID={link.testID}
          hitSlop={{ top: 14, bottom: 14, left: 4, right: 4 }}
          onPress={() => {
            void Linking.openURL(link.url);
          }}
        >
          <Text
            fontFamily="$body"
            fontSize="$2"
            lineHeight="$2"
            color={WATER_TEXT}
            textDecorationLine="underline"
          >
            {link.label}
          </Text>
        </Pressable>
      ))}
    </XStack>
  );
}

interface DayWordsProps {
  spot: Spot;
  hour: HourlyConditions | undefined;
  scene: SolarScene;
}

function DayWords({ spot, hour, scene }: DayWordsProps) {
  const facts = surfHourFacts(hour);
  const tag = boardTag(hour === undefined ? undefined : assessHour(hour, spot).board);
  return (
    <YStack alignItems="center" gap="$2" marginTop="$4">
      <Text
        fontFamily="$body"
        fontSize="$2"
        fontWeight="600"
        letterSpacing={3.6}
        textTransform="uppercase"
        color={scene.phase === 'day' ? scene.text : EYEBROW_WARM}
      >
        Tonnta · Waves now
      </Text>
      <Text
        accessibilityRole="header"
        accessibilityLabel={`${spot.name} surf conditions: waves ${facts.waveHeight}`}
        testID="surf-wave-height"
        fontFamily="$display"
        fontSize={76}
        lineHeight={80}
        fontWeight="600"
        letterSpacing={-1}
        color={scene.text}
      >
        {facts.waveHeight}
      </Text>
      <Text
        fontFamily="$mono"
        fontSize={13}
        lineHeight={20}
        color={scene.textMuted}
        textAlign="center"
        maxWidth={300}
      >
        {`period ${facts.wavePeriod} · gusts ${facts.windGust} · sea ${facts.seaTemp}`}
      </Text>
      {tag === undefined ? null : (
        <XStack alignItems="center" gap="$3" marginTop="$4" testID="surf-board">
          <Text fontFamily="$body" fontSize="$2" color={scene.textMuted}>
            Board
          </Text>
          <XStack
            paddingHorizontal="$7"
            paddingVertical="$3"
            borderRadius={999}
            backgroundColor="$accent"
          >
            <Text fontFamily="$display" fontSize={14} fontWeight="600" color="$background">
              {tag}
            </Text>
          </XStack>
        </XStack>
      )}
    </YStack>
  );
}

interface NightWordsProps {
  spot: Spot;
  sunrise: string | undefined;
  firstLight: HourlyConditions | undefined;
  scene: SolarScene;
}

function NightWords({ spot, sunrise, firstLight, scene }: NightWordsProps) {
  const words = nightWords(spot.name, 'surf', sunrise, spot.timezone);
  return (
    <YStack gap="$2" marginTop="$6" testID="dark-hero-copy">
      <Text
        fontFamily="$body"
        fontSize={13}
        fontWeight="600"
        letterSpacing={1.8}
        textTransform="uppercase"
        color={scene.textMuted}
      >
        {words.eyebrow}
      </Text>
      <Text
        accessibilityRole="header"
        accessibilityLabel={`${spot.name}: ${words.heading}`}
        testID="dark-heading"
        fontFamily="$display"
        fontSize={48}
        lineHeight={50}
        fontWeight="700"
        letterSpacing={-1}
        color={scene.text}
      >
        {words.heading}
      </Text>
      <Text fontFamily="$body" fontSize={16} lineHeight={24} color={scene.text}>
        {words.body}
      </Text>
      {firstLight === undefined ? null : (
        <YStack
          marginTop="$5"
          padding="$6"
          borderRadius={12}
          borderWidth={1}
          borderColor="#22404C"
          backgroundColor="rgba(18,38,48,0.6)"
        >
          <Text fontFamily="$body" fontSize={14} lineHeight={21} color="#C9D4D2">
            <Text fontWeight="700" color="#E8ECEB">
              {firstLightHeading(firstLightLabel(firstLight.time, sunrise, spot.timezone))}
            </Text>
            {` ${surfFactsLine(surfHourFacts(firstLight))}`}
          </Text>
        </YStack>
      )}
    </YStack>
  );
}

interface WaterFactsProps {
  hour: HourlyConditions;
  /** The buoy and next-tide chips, each missing when there is no reading. */
  extraChips: (SurfChip | undefined)[];
}

function WaterFacts({ hour, extraChips }: WaterFactsProps) {
  const facts = surfHourFacts(hour);
  const chips = [...surfChips(hour), ...extraChips].filter((chip) => chip !== undefined);
  return (
    <YStack gap="$4">
      <Text
        fontFamily="$mono"
        fontSize={11}
        letterSpacing={0.7}
        color={WATER_TEXT}
        textAlign="center"
      >
        {`wind ${facts.windSpeed} ${facts.windDirection} · ${facts.windState}`}
      </Text>
      <XStack gap="$3" flexWrap="wrap" testID="surf-chips">
        {chips.map((chip) => (
          <YStack
            key={chip.label}
            flexGrow={1}
            flexBasis="40%"
            alignItems="center"
            paddingVertical="$4"
            borderRadius={14}
            borderWidth={1}
            borderColor="rgba(214, 228, 224, 0.16)"
            backgroundColor="rgba(10, 28, 33, 0.42)"
          >
            <Text fontFamily="$display" fontSize={19} fontWeight="600" color={WATER_TEXT}>
              {chip.value}
            </Text>
            <Text
              fontFamily="$body"
              fontSize={10}
              letterSpacing={1}
              textTransform="uppercase"
              color={WATER_TEXT_MUTED}
            >
              {chip.label}
            </Text>
          </YStack>
        ))}
      </XStack>
    </YStack>
  );
}
