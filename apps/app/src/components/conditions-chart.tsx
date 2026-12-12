import { useRef, useState } from 'react';

import type { GestureResponderEvent, LayoutChangeEvent } from 'react-native';
import { View } from 'react-native';

import Svg, { Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Text, useThemeName, XStack, YStack } from '@tonnta/ui';

import type { ChartBox } from '@/chart/chart-geometry';
import { buildChartGeometry, hourIndexAt } from '@/chart/chart-geometry';
import { useAnalytics } from '@/lib/analytics';
import { baseThemeName, chartPalette } from '@/lib/chart-palette';
import { formatHour } from '@/lib/format';
import type { SurfChartHour } from '@/lib/surf-forecast';
import { surfChartHourLabel } from '@/lib/surf-forecast';

import { Eyebrow } from './screen';

const HEIGHT = 168;
const BOX_MARGINS = { top: 12, right: 8, bottom: 22, left: 8 };

interface ConditionsChartProps {
  spotId: string;
  timezone: string;
  hours: SurfChartHour[];
}

/**
 * The next 24 hours: wave height over shaded night bands, wind as a second
 * line. Drag across it to read any hour.
 */
export function ConditionsChart({ spotId, hours, timezone }: ConditionsChartProps) {
  const { track } = useAnalytics();
  const palette = chartPalette(baseThemeName(useThemeName()));
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState(0);
  // Page x of the chart's left edge, taken when a touch starts. Move events
  // report locationX against whichever child is under the finger on Android,
  // so scrubbing tracks pageX against this instead.
  const originX = useRef(0);

  const box: ChartBox = { width, height: HEIGHT, ...BOX_MARGINS };
  const geometry = buildChartGeometry(hours, { width, height: HEIGHT, ...BOX_MARGINS });

  if (hours.length === 0) return null;

  const selectedIndex = Math.min(selected, hours.length - 1);
  const hour = hours[selectedIndex];
  if (hour === undefined) return null;
  const missingHours = hours.filter((slot) => slot.waveHeightM === undefined).length;
  const marker = geometry.centres[selectedIndex] ?? 0;
  const selectedLabel = surfChartHourLabel(hour, timezone);

  const select = (x: number) => setSelected(hourIndexAt(x, hours.length, box));
  const startScrub = (event: GestureResponderEvent) => {
    originX.current = event.nativeEvent.pageX - event.nativeEvent.locationX;
    select(event.nativeEvent.locationX);
  };
  const moveScrub = (event: GestureResponderEvent) => {
    select(event.nativeEvent.pageX - originX.current);
  };
  const endScrub = () => {
    track('chart_scrubbed', { spot: spotId, hours_ahead: selectedIndex });
  };

  return (
    <YStack gap="$4">
      <Eyebrow>Next 24 hours</Eyebrow>
      <Text color="$color" fontFamily="$body" accessibilityLiveRegion="polite">
        {selectedLabel}
      </Text>
      {missingHours > 0 ? (
        <Text color="$colorMuted" fontFamily="$body">
          {missingHours === 24
            ? 'Hourly forecast unavailable.'
            : `Forecast unavailable for ${missingHours} of the next 24 hours.`}
        </Text>
      ) : null}
      <View
        testID="conditions-chart"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Wave height and wind forecast for the next 24 hours"
        accessibilityValue={{ text: selectedLabel }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const step = nativeEvent.actionName === 'increment' ? 1 : -1;
          setSelected((index) => Math.min(Math.max(index + step, 0), hours.length - 1));
        }}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={startScrub}
        onResponderMove={moveScrub}
        onResponderRelease={endScrub}
        style={{ height: HEIGHT }}
      >
        {width > 0 ? (
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            {geometry.bands.map((band) =>
              band.daylight ? null : (
                <Rect
                  key={band.x}
                  x={band.x}
                  y={BOX_MARGINS.top}
                  width={Math.max(band.width - 1, 0)}
                  height={HEIGHT - BOX_MARGINS.top - BOX_MARGINS.bottom}
                  fill={palette.night}
                  opacity={palette.nightOpacity}
                />
              )
            )}
            <Path d={geometry.waveArea} fill={palette.wave} opacity={0.18} />
            <Path d={geometry.waveLine} stroke={palette.wave} strokeWidth={2} fill="none" />
            <Path
              d={geometry.windLine}
              stroke={palette.wind}
              strokeWidth={1.5}
              strokeDasharray="4 4"
              fill="none"
            />
            <Line
              x1={marker}
              x2={marker}
              y1={BOX_MARGINS.top}
              y2={HEIGHT - BOX_MARGINS.bottom}
              stroke={palette.marker}
              strokeWidth={2}
            />
            {geometry.ticks.map((tick) => (
              <SvgText
                key={tick.time}
                x={tick.x}
                y={HEIGHT - 6}
                fontSize={11}
                fill={palette.label}
                textAnchor="middle"
              >
                {formatHour(tick.time, timezone)}
              </SvgText>
            ))}
          </Svg>
        ) : null}
      </View>
      {missingHours < 24 ? (
        <XStack gap="$6" flexWrap="wrap">
          <Text fontFamily="$body" fontSize="$2" color="$colorMuted">
            {`── waves (to ${geometry.waveMaxM}m)`}
          </Text>
          <Text fontFamily="$body" fontSize="$2" color="$colorMuted">
            {`- - wind (to ${geometry.windMaxKmh}km/h)`}
          </Text>
        </XStack>
      ) : null}
    </YStack>
  );
}
