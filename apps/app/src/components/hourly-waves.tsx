import { useRef } from 'react';

import { FlatList, Pressable, View } from 'react-native';

import Svg, { G, Path } from 'react-native-svg';

import {
  CREST_PATH,
  crestsFor,
  ENERGY_NOTE,
  FOAM_PATH,
  hourColumnWords,
  hourHeadline,
  hourSpokenLabel,
  steppedIndex,
  swellText,
  useHourlyWaves,
  waveColours,
} from '@tonnta/feature-hourly-waves';
import type { WaveHour } from '@tonnta/feature-hourly-waves';
import type { HourlyConditions } from '@tonnta/types';
import { Text, useThemeName, YStack } from '@tonnta/ui';

import { baseThemeName, chartPalette } from '@/lib/chart-palette';

import { Eyebrow } from './screen';

const COLUMN = 52;
const CRESTS = { width: COLUMN, height: 80 };

interface HourColumnProps {
  hour: WaveHour;
  scaleM: number;
  selected: boolean;
  light: boolean;
  timezone: string;
  onPress: () => void;
}

function HourColumn({ hour, scaleM, selected, light, timezone, onPress }: HourColumnProps) {
  const colours = waveColours(light);
  const { label } = chartPalette(light ? 'day' : 'dawn');
  const words = hourColumnWords(hour, timezone);
  return (
    <Pressable onPress={onPress}>
      <YStack
        width={COLUMN}
        alignItems="center"
        paddingVertical="$2"
        borderRadius="$3"
        backgroundColor={selected ? '$surfaceRaised' : 'transparent'}
      >
        <Text height={18} fontFamily="$body" fontSize="$2" fontWeight="600" color="$color">
          {hour.dayLabel ?? ' '}
        </Text>
        <Text fontFamily="$body" fontSize="$2" color="$colorMuted">
          {words.clock}
        </Text>
        <Svg width={CRESTS.width} height={CRESTS.height}>
          {crestsFor(hour.conditions, scaleM, CRESTS).map((crest) => (
            <G
              key={crest.tone}
              transform={`translate(${crest.x} ${crest.y}) scale(${crest.width} ${crest.height})`}
            >
              <Path d={CREST_PATH} fill={colours[crest.tone]} opacity={0.85} />
              <Path d={FOAM_PATH} fill={colours.foam} />
            </G>
          ))}
        </Svg>
        <Text fontFamily="$body" fontSize="$2" fontWeight="600" color="$color">
          {words.height}
        </Text>
        <Text fontFamily="$body" fontSize="$2" fontWeight="600" color={colours.energy}>
          {words.energy}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          {words.windArrowDeg === undefined ? null : (
            <Svg width={11} height={11} viewBox="0 0 16 16">
              <Path
                d="M8 1 13 14 8 11 3 14Z"
                fill={label}
                transform={`rotate(${words.windArrowDeg} 8 8)`}
              />
            </Svg>
          )}
          <Text fontFamily="$body" fontSize="$2" color="$colorMuted">
            {words.wind}
          </Text>
        </View>
      </YStack>
    </Pressable>
  );
}

interface HourlyWavesProps {
  hours: HourlyConditions[];
  timezone: string;
  now: number;
}

/** Every forecast hour as waves drawn to height, with its energy and wind underneath. */
export function HourlyWaves({ hours: forecast, timezone, now }: HourlyWavesProps) {
  const light = baseThemeName(useThemeName()) === 'day';
  const colours = waveColours(light);
  const list = useRef<FlatList<WaveHour>>(null);
  const { hours, scaleM, selected, selectedIndex, select } = useHourlyWaves(
    forecast,
    timezone,
    now
  );
  if (selected === undefined) return null;
  const { conditions } = selected;
  const spoken = hourSpokenLabel(selected, timezone);

  return (
    <YStack gap="$3">
      <Eyebrow>Hour by hour</Eyebrow>
      <Text fontFamily="$body" fontSize="$3" lineHeight="$3" color="$color">
        {hourHeadline(selected, timezone)}
      </Text>
      {conditions?.primarySwell === undefined && conditions?.secondarySwell === undefined ? null : (
        <YStack>
          <Text fontFamily="$body" fontSize="$3" lineHeight="$3" color={colours.primary}>
            {`Primary ${swellText(conditions.primarySwell)}`}
          </Text>
          <Text fontFamily="$body" fontSize="$3" lineHeight="$3" color={colours.secondary}>
            {`Secondary ${swellText(conditions.secondarySwell)}`}
          </Text>
        </YStack>
      )}
      <View
        testID="hourly-waves"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Hourly waves, energy and wind"
        accessibilityValue={{ text: spoken }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const step = nativeEvent.actionName === 'increment' ? 1 : -1;
          const index = steppedIndex(hours.length, selectedIndex, step);
          select(index);
          list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: false });
        }}
      >
        <FlatList
          ref={list}
          horizontal
          data={hours}
          extraData={selectedIndex}
          keyExtractor={(hour) => hour.time}
          getItemLayout={(_, index) => ({ length: COLUMN, offset: COLUMN * index, index })}
          initialNumToRender={10}
          windowSize={5}
          showsHorizontalScrollIndicator={false}
          renderItem={({ item, index }) => (
            <HourColumn
              hour={item}
              scaleM={scaleM}
              selected={index === selectedIndex}
              light={light}
              timezone={timezone}
              onPress={() => select(index)}
            />
          )}
        />
      </View>
      <Text fontFamily="$body" fontSize="$2" color="$colorMuted">
        {`Waves m · energy kJ · wind km/h. ${ENERGY_NOTE}`}
      </Text>
    </YStack>
  );
}
