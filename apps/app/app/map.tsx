import { useState } from 'react';

import { Linking, Pressable, TextInput } from 'react-native';

import { router } from 'expo-router';

import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

import {
  formatDayName,
  formatHour,
  groupBreaks,
  irelandCoast,
  mapPoint,
  searchBreaks,
} from '@tonnta/data';
import type { MapBreak } from '@tonnta/data';
import {
  sampleSwellSource,
  swellAtMapPoint,
  swellReadingLine,
  useMapSwell,
} from '@tonnta/feature-map-swell';
import type { SwellSource } from '@tonnta/feature-map-swell';
import { Text, XStack, YStack } from '@tonnta/ui';

import { MapSwellLayer } from '@/components/map-swell-layer';
import { Body, Heading, Screen } from '@/components/screen';
import { E2E_BUILD } from '@/lib/e2e-clock';
import { updateSettings } from '@/lib/settings-store';

/** The app cannot read the published frame images yet, so only end-to-end builds have a run. */
const noSwellSource: SwellSource = {
  sample: false,
  loadManifest: () => Promise.reject(new Error('no swell source in the app yet')),
  loadFrame: () => Promise.reject(new Error('no swell source in the app yet')),
};
const SWELL_SOURCE: SwellSource = E2E_BUILD ? sampleSwellSource() : noSwellSource;
const SWELL_LABELS = {
  swell1: 'Swell 1',
  swell2: 'Swell 2',
  swell3: 'Swell 3',
  windsea: 'Wind sea',
};

function openBeach(beach: MapBreak) {
  if (beach.spotId) {
    updateSettings({ spotId: beach.spotId });
    router.dismissTo('/');
  } else if (beach.sourceUrl) {
    void Linking.openURL(beach.sourceUrl);
  }
}

export default function MapScreen() {
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState(false);
  const [cluster, setCluster] = useState<MapBreak[]>();
  const matches = searchBreaks(query, only);
  const results = cluster ?? matches;
  const swell = useMapSwell(SWELL_SOURCE);
  const ready = swell.state.status === 'ready' ? swell.state : undefined;
  const field = ready?.field;
  const chosen = results[0];
  const lastFrame = ready ? ready.manifest.frames.length - 1 : 0;
  return (
    <Screen keyboardShouldPersistTaps="handled">
      <Pressable accessibilityRole="button" onPress={() => router.back()}>
        <Body>← Spots</Body>
      </Pressable>
      <Heading>Surf map</Heading>
      <TextInput
        value={query}
        onChangeText={(value) => {
          setQuery(value);
          setCluster(undefined);
        }}
        accessibilityLabel="Search Irish surf spots"
        placeholder="Search beaches or regions"
        placeholderTextColor="#A9BDBF"
        style={{
          padding: 14,
          fontSize: 16,
          borderRadius: 12,
          color: '#E8ECEB',
          backgroundColor: '#122630',
        }}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: only }}
        onPress={() => {
          setOnly(!only);
          setCluster(undefined);
        }}
      >
        <Body>{only ? '☑ Tonnta forecasts only' : '☐ Tonnta forecasts only'}</Body>
      </Pressable>
      <YStack
        borderRadius="$6"
        overflow="hidden"
        backgroundColor="#102833"
        width="100%"
        maxWidth={420}
        alignSelf="center"
        aspectRatio={390 / 486}
      >
        {ready && field && <MapSwellLayer field={field} manifest={ready.manifest} />}
        <Svg width="100%" height="100%" viewBox="0 0 390 486">
          <Path d={irelandCoast} fill="#315653" stroke="#86b9ae" strokeWidth={1.3} />
          <SvgText
            x={202}
            y={243}
            textAnchor="middle"
            fill="#c6e2dc"
            fontSize={18}
            letterSpacing={4}
          >
            ÉIRE
          </SvgText>
          {groupBreaks(matches).map(({ x, y, beaches }) => {
            const active = cluster?.[0] && beaches.includes(cluster[0]);
            return (
              <G
                key={beaches.map((b) => b.name).join(', ')}
                onPress={() => setCluster(beaches)}
                accessibilityLabel={beaches.map((b) => b.name).join(', ')}
              >
                <Circle cx={x} cy={y} r={14} fill="transparent" />
                <Circle
                  cx={x}
                  cy={y}
                  r={beaches.length > 1 ? 11 : 6}
                  fill={active ? '#ffc26a' : '#d0eee6'}
                  stroke="#0c2530"
                  strokeWidth={2}
                />
                {beaches.length > 1 && (
                  <SvgText
                    x={x}
                    y={y + 3.5}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight="700"
                    fill="#0c2530"
                  >
                    {String(beaches.length)}
                  </SvgText>
                )}
              </G>
            );
          })}
        </Svg>
      </YStack>
      {ready && (
        <YStack gap="$4">
          <XStack gap="$4" alignItems="center" flexWrap="wrap">
            {ready.manifest.tiles.map((name) => (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityState={{ selected: swell.tile === name }}
                onPress={() => swell.setTile(name)}
                style={{
                  paddingVertical: 8,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: 'rgba(214,224,219,0.35)',
                  backgroundColor: swell.tile === name ? '#d0eee6' : 'transparent',
                }}
              >
                <Text
                  fontFamily="$body"
                  fontSize="$4"
                  color={swell.tile === name ? '#0c2530' : '$color'}
                >
                  {SWELL_LABELS[name]}
                </Text>
              </Pressable>
            ))}
          </XStack>
          <XStack gap="$5" alignItems="center" justifyContent="space-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Earlier forecast time"
              disabled={ready.frameIndex === 0}
              onPress={() => swell.setFrameIndex(Math.max(0, ready.frameIndex - 1))}
            >
              <Body muted={ready.frameIndex === 0}>← Earlier</Body>
            </Pressable>
            <Text fontFamily="$body" color="$color" fontSize="$5" fontWeight="600">
              {`${formatDayName(ready.frame.validTime, 'Europe/Dublin')} ${formatHour(ready.frame.validTime, 'Europe/Dublin')}`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Later forecast time"
              disabled={ready.frameIndex === lastFrame}
              onPress={() => swell.setFrameIndex(Math.min(lastFrame, ready.frameIndex + 1))}
            >
              <Body muted={ready.frameIndex === lastFrame}>Later →</Body>
            </Pressable>
          </XStack>
          {ready.load === 'failed' && <Body>This forecast time could not be loaded.</Body>}
          {chosen && field && (
            <Body>
              {`Off ${chosen.name}: ${swellReadingLine(swellAtMapPoint(field, ready.manifest, mapPoint(chosen)))}`}
            </Body>
          )}
          <Body muted>
            {(ready.sample
              ? 'Sample data, not a forecast.'
              : 'Open-water model estimates from NOAA GFS-Wave, not breaking waves at the beach.') +
              ' Paler water is taller swell.'}
          </Body>
        </YStack>
      )}
      <Body muted>
        Tap a marker to see nearby breaks. Approximate locations only. These are not beach
        entrances.
      </Body>
      {cluster && (
        <Pressable accessibilityRole="button" onPress={() => setCluster(undefined)}>
          <Body>Show all matches</Body>
        </Pressable>
      )}
      <Body>{`${results.length} spots`}</Body>
      {results.map((beach) => (
        <Pressable
          accessibilityRole="link"
          key={beach.name + beach.region}
          onPress={() => openBeach(beach)}
        >
          <YStack padding="$5" backgroundColor="$surfaceRaised" borderRadius="$4">
            <Text fontFamily="$body" color="$color" fontSize="$5" fontWeight="600">
              {beach.name}
            </Text>
            <Body muted>
              {beach.region + (beach.spotId ? ' · Tonnta forecast' : ' · Surf-Forecast guide ↗')}
            </Body>
          </YStack>
        </Pressable>
      ))}
      <Body muted>Coastline from Natural Earth · Locations from Tonnta and Surf-Forecast.</Body>
    </Screen>
  );
}
