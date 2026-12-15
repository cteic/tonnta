import { useState } from 'react';

import { Linking, Pressable } from 'react-native';

import { router } from 'expo-router';

import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

import { groupBreaks, irelandCoast, searchBreaks } from '@tonnta/data';
import type { MapBreak } from '@tonnta/data';
import { Input, Text, YStack } from '@tonnta/ui';

import { Body, Heading, Screen } from '@/components/screen';
import { MAP_HEIGHT, MAP_WIDTH, markerTouchArea } from '@/lib/map-marker';
import { updateSettings } from '@/lib/settings-store';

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
  const [focused, setFocused] = useState<string>();
  const matches = searchBreaks(query, only);
  const results = cluster ?? matches;
  const groups = groupBreaks(matches).map((group) => ({
    ...group,
    names: group.beaches.map((beach) => beach.name).join(', '),
  }));
  return (
    <Screen keyboardShouldPersistTaps="handled">
      <Pressable accessibilityRole="button" onPress={() => router.back()}>
        <Body>← Spots</Body>
      </Pressable>
      <Heading>Surf map</Heading>
      <Input
        unstyled
        value={query}
        onChangeText={(value) => {
          setQuery(value);
          setCluster(undefined);
        }}
        accessibilityLabel="Search Irish surf spots"
        placeholder="Search beaches or regions"
        placeholderTextColor="$colorMuted"
        padding={14}
        fontSize={16}
        borderRadius={12}
        borderWidth={0}
        color="$color"
        backgroundColor="$surfaceRaised"
        focusVisibleStyle={{ outlineWidth: 2, outlineStyle: 'solid', outlineColor: '#ffc26a' }}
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
        aspectRatio={MAP_WIDTH / MAP_HEIGHT}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}>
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
          {groups.map(({ x, y, beaches, names }) => {
            const active = cluster?.[0] && beaches.includes(cluster[0]);
            return (
              <G key={names}>
                {focused === names && (
                  <Circle cx={x} cy={y} r={15} fill="none" stroke="#ffc26a" strokeWidth={2} />
                )}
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
        {groups.map(({ x, y, beaches, names }) => (
          <Pressable
            key={names}
            accessibilityRole="button"
            accessibilityLabel={names}
            onPress={() => setCluster(beaches)}
            onFocus={() => setFocused(names)}
            onBlur={() => setFocused(undefined)}
            style={{ position: 'absolute', ...markerTouchArea(x, y) }}
          />
        ))}
      </YStack>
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
