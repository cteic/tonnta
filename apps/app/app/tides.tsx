import { Pressable } from 'react-native';

import { router } from 'expo-router';

import { Text, XStack, YStack } from '@tonnta/ui';

import { LiveTideCard } from '@/components/live-tide-card';
import { Body, Eyebrow, Heading, Screen } from '@/components/screen';
import { formatHour } from '@/lib/format';
import { appSpot } from '@/lib/settings';
import { useSettings } from '@/lib/settings-store';
import { tideDays, tideStationLabel } from '@/lib/tide-days';
import { useSpotOutlook } from '@/lib/use-spot-outlook';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function TidesScreen() {
  const spot = appSpot(useSettings().spotId);
  const state = useSpotOutlook(spot.id);
  const outlook = state.status === 'ready' ? state.outlook : state.previous;
  const days = outlook === undefined ? [] : tideDays(outlook.tides, spot.timezone, Date.now());
  const hasTides = days.some((day) => day.rows.length > 0);

  let body = <Body muted>Reading the tide tables…</Body>;
  if (spot.tideStationId === undefined) {
    body = <Body>There are no tide predictions for this spot.</Body>;
  } else if (outlook !== undefined && !hasTides) {
    body = <Body>Tide predictions are unavailable right now.</Body>;
  } else if (state.status === 'error' && outlook === undefined) {
    body = <Body>Tide predictions are unavailable right now.</Body>;
  } else if (hasTides) {
    body = (
      <YStack gap="$8">
        {days.map((day) => (
          <YStack key={day.date} gap="$3" testID={`tide-day-${day.label.toLowerCase()}`}>
            <Eyebrow>{day.label}</Eyebrow>
            {day.rows.map((row) => (
              <XStack
                key={row.time}
                justifyContent="space-between"
                alignItems="center"
                paddingVertical="$3"
                opacity={row.past ? 0.5 : 1}
                accessible
                accessibilityLabel={`${row.kind === 'high' ? 'High' : 'Low'} tide at ${formatHour(row.time, spot.timezone)}, ${row.height} against mean sea level${row.past ? ', passed' : ''}`}
              >
                <Text fontFamily="$mono" fontSize="$5" color="$color" width={72}>
                  {formatHour(row.time, spot.timezone)}
                </Text>
                <Text fontFamily="$body" fontSize="$5" fontWeight="600" color="$color" flex={1}>
                  {row.kind === 'high' ? 'High' : 'Low'}
                </Text>
                <Text fontFamily="$mono" fontSize="$5" color="$color">
                  {row.height}
                </Text>
              </XStack>
            ))}
          </YStack>
        ))}
        <Body muted>Heights are relative to mean sea level (OD Malin).</Body>
      </YStack>
    );
  }

  return (
    <Screen>
      <YStack gap="$3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to the surf"
          testID="tides-back"
          hitSlop={12}
          onPress={goBack}
        >
          <Text fontFamily="$body" fontSize="$4" fontWeight="600" color="$accent">
            ← Surf
          </Text>
        </Pressable>
        <Heading>Tide times</Heading>
        <Eyebrow>{spot.name}</Eyebrow>
      </YStack>

      <YStack gap="$5" padding="$8" borderRadius="$6" backgroundColor="$surfaceRaised">
        {body}
        {spot.tideStationId === undefined ? null : (
          <Body
            muted
          >{`Marine Institute predictions for ${tideStationLabel(spot.tideStationId)}.`}</Body>
        )}
      </YStack>

      <LiveTideCard spotId={spot.id} />
    </Screen>
  );
}
