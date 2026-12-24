import { useRef } from 'react';

import { FlatList, Pressable, View } from 'react-native';

import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

import {
  CREST_PATH,
  crestsFor,
  ENERGY_NOTE,
  FOAM_PATH,
  hourColumnWords,
  hourHeadline,
  hourSpokenLabel,
  steppedIndex,
  TIDE_NOTE,
  tideColumnFor,
  tideMarkWords,
  tideText,
  useHourlyWaves,
  waveColours,
  WIND_BADGE_PATH,
  WIND_BADGE_SIZE,
} from '@tonnta/feature-hourly-waves';
import type { TideCurve, WaveHour } from '@tonnta/feature-hourly-waves';
import type { HourlyConditions, TideEvent } from '@tonnta/types';
import { Text, useThemeName, YStack } from '@tonnta/ui';

import { baseThemeName, chartPalette } from '@/lib/chart-palette';
import { seaComponentLines, seaFreshnessLine } from '@/lib/sea-components';

import { Eyebrow } from './screen';

const COLUMN = 52;
const CRESTS = { width: COLUMN, height: 80 };
const TIDE = { width: COLUMN, height: 48 };
const HOUR_MS = 3_600_000;

interface TurnedArrowProps {
  degrees: number;
  colour: string;
}

function TurnedArrow({ degrees, colour }: TurnedArrowProps) {
  return (
    <Svg width={11} height={11} viewBox="0 0 16 16">
      <Path d="M8 1 13 14 8 11 3 14Z" fill={colour} transform={`rotate(${degrees} 8 8)`} />
    </Svg>
  );
}

interface HourColumnProps {
  hour: WaveHour;
  scaleM: number;
  selected: boolean;
  light: boolean;
  timezone: string;
  tide: TideCurve | undefined;
  /** Set on the hour in progress. */
  now: number | undefined;
  onPress: () => void;
}

function HourColumn({
  hour,
  scaleM,
  selected,
  light,
  timezone,
  tide,
  now,
  onPress,
}: HourColumnProps) {
  const colours = waveColours(light);
  const { label } = chartPalette(light ? 'day' : 'dawn');
  const words = hourColumnWords(hour, timezone);
  const tideColumn = tide === undefined ? undefined : tideColumnFor(tide, hour.timeMs, TIDE);
  const mark = tideColumn?.marks[0]?.mark;
  const markWords = mark === undefined ? undefined : tideMarkWords(mark, timezone);
  return (
    <Pressable onPress={onPress}>
      <YStack
        width={COLUMN}
        alignItems="center"
        paddingVertical="2"
        borderRadius="3"
        backgroundColor={selected ? 'surfaceRaised' : 'transparent'}
      >
        <Text height={18} fontFamily="body" fontSize="2" fontWeight="600" color="color">
          {hour.dayLabel ?? ' '}
        </Text>
        <Text fontFamily="body" fontSize="2" color="colorMuted">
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
        <Text fontFamily="body" fontSize="2" fontWeight="600" color="color">
          {words.height}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          {words.waveArrowDeg === undefined ? null : (
            <TurnedArrow degrees={words.waveArrowDeg} colour={label} />
          )}
          <Text fontFamily="body" fontSize="2" color="color">
            {words.waveFrom}
          </Text>
        </View>
        <Text fontFamily="body" fontSize="2" fontWeight="600" color={colours.energy}>
          {words.energy}
        </Text>
        <Svg
          width={38}
          height={38}
          viewBox={`0 0 ${WIND_BADGE_SIZE} ${WIND_BADGE_SIZE}`}
          style={{ marginTop: 4 }}
        >
          {words.windArrowDeg === undefined ? null : (
            <Path
              d={WIND_BADGE_PATH}
              fill={colours.wind}
              transform={`rotate(${words.windArrowDeg} 20 20)`}
            />
          )}
          <SvgText
            x={20}
            y={24.5}
            textAnchor="middle"
            fontSize={13}
            fontWeight="700"
            fill={words.windArrowDeg === undefined ? label : colours.windText}
          >
            {words.wind}
          </SvgText>
        </Svg>
        <Text fontFamily="body" fontSize="2" color="color">
          {words.windFrom}
        </Text>
        <Text fontFamily="body" fontSize={11} color="colorMuted" numberOfLines={1}>
          {words.windState === '' ? ' ' : words.windState}
        </Text>
        {tideColumn === undefined ? null : (
          <>
            <Svg width={TIDE.width} height={TIDE.height} style={{ marginTop: 6 }}>
              {tideColumn.line === undefined || tideColumn.area === undefined ? null : (
                <>
                  <Path d={tideColumn.area} fill={colours.tide} opacity={0.2} />
                  <Path d={tideColumn.line} fill="none" stroke={colours.tide} strokeWidth={2} />
                </>
              )}
              {tideColumn.marks.map(({ x, y, mark: { time } }) => (
                <Circle key={time} cx={x} cy={y} r={3.5} fill={colours.tide} />
              ))}
              {now === undefined ? null : (
                <Path
                  d={`M${((now - hour.timeMs) / HOUR_MS) * TIDE.width} 0V${TIDE.height}`}
                  stroke={label}
                />
              )}
            </Svg>
            <Text fontFamily="body" fontSize="2" fontWeight="600" color={colours.tide}>
              {markWords?.clock ?? ' '}
            </Text>
            <Text fontFamily="body" fontSize="2" color={colours.tide}>
              {markWords?.height ?? ' '}
            </Text>
          </>
        )}
      </YStack>
    </Pressable>
  );
}

interface HourlyWavesProps {
  hours: HourlyConditions[];
  tides: TideEvent[];
  timezone: string;
  now: number;
  /** When the forecast was read from its source. */
  readAt: number;
}

/** Every forecast hour as waves drawn to height, with their direction, energy, wind and tide. */
export function HourlyWaves({ hours: forecast, tides, timezone, now, readAt }: HourlyWavesProps) {
  const light = baseThemeName(useThemeName()) === 'day';
  const colours = waveColours(light);
  const list = useRef<FlatList<WaveHour>>(null);
  const { hours, scaleM, selected, selectedIndex, select, tide } = useHourlyWaves(
    forecast,
    tides,
    timezone,
    now
  );
  if (selected === undefined) return null;
  const seaLines = seaComponentLines(selected.conditions);
  const selectedTide = tideText(tide, Math.max(selected.timeMs, now));
  const spoken = [hourSpokenLabel(selected, timezone), selectedTide].filter(Boolean).join(' ');

  return (
    <YStack gap="3">
      <Eyebrow>Hour by hour</Eyebrow>
      <Text fontFamily="body" fontSize="3" lineHeight="3" color="color">
        {hourHeadline(selected, timezone)}
      </Text>
      {seaLines.length === 0 ? null : (
        <YStack testID="sea-components">
          {seaLines.map((line) => (
            <Text
              key={line.text}
              fontFamily="body"
              fontSize="3"
              lineHeight="3"
              color={colours[line.part]}
            >
              {line.text}
            </Text>
          ))}
          <Text testID="sea-freshness" fontFamily="body" fontSize="2" color="colorMuted">
            {seaFreshnessLine(readAt, timezone)}
          </Text>
        </YStack>
      )}
      {selectedTide === undefined ? null : (
        <Text fontFamily="body" fontSize="3" lineHeight="3" color={colours.tide}>
          {selectedTide}
        </Text>
      )}
      <View
        testID="hourly-waves"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Hourly waves, energy, wind and tide"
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
          extraData={[selectedIndex, now, tide]}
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
              tide={tide}
              now={index === 0 && now >= item.timeMs ? now : undefined}
              onPress={() => select(index)}
            />
          )}
        />
      </View>
      <Text fontFamily="body" fontSize="2" color="colorMuted">
        {`Waves m, then where they come from · energy kJ · wind km/h. ${ENERGY_NOTE}${
          tide === undefined ? '' : ` ${TIDE_NOTE}`
        }`}
      </Text>
    </YStack>
  );
}
