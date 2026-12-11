import { Pressable } from 'react-native';

import { router } from 'expo-router';

import { Text, XStack, YStack } from '@tonnta/ui';

import { LiveTideCard } from '@/components/live-tide-card';
import { Body, Eyebrow, Heading, Screen } from '@/components/screen';
import { formatHour } from '@/lib/format';
import { appSpot } from '@/lib/settings';
import { useSettings } from '@/lib/settings-store';
import type { TideDay, TideRow, TideTableStatus } from '@/lib/tide-days';
import { tideDays, tideRowLabel, tideStationLabel, tideTableStatus } from '@/lib/tide-days';
import { useForegroundNow } from '@/lib/use-foreground-now';
import { tidesOf, useTideTable } from '@/lib/use-tide-table';

const CLOCK_MS = 30_000;

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

interface TidesHeaderProps {
  spotName: string;
  onBack: () => void;
}

function TidesHeader({ spotName, onBack }: TidesHeaderProps) {
  return (
    <YStack gap="$3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to the surf"
        testID="tides-back"
        hitSlop={12}
        onPress={onBack}
      >
        <Text fontFamily="$body" fontSize="$4" fontWeight="600" color="$accent">
          ← Surf
        </Text>
      </Pressable>
      <Heading>Tide times</Heading>
      <Eyebrow>{spotName}</Eyebrow>
    </YStack>
  );
}

interface TideRowLineProps {
  row: TideRow;
  timezone: string;
}

function TideRowLine({ row, timezone }: TideRowLineProps) {
  const hour = formatHour(row.time, timezone);
  return (
    <XStack
      justifyContent="space-between"
      alignItems="center"
      paddingVertical="$3"
      opacity={row.past ? 0.5 : 1}
      accessible
      accessibilityLabel={tideRowLabel(row, hour)}
    >
      <Text fontFamily="$mono" fontSize="$5" color="$color" width={72}>
        {hour}
      </Text>
      <Text fontFamily="$body" fontSize="$5" fontWeight="600" color="$color" flex={1}>
        {row.kind === 'high' ? 'High' : 'Low'}
      </Text>
      <Text fontFamily="$mono" fontSize="$5" color="$color">
        {row.height}
      </Text>
    </XStack>
  );
}

interface TideTableProps {
  days: TideDay[];
  timezone: string;
}

function TideTable({ days, timezone }: TideTableProps) {
  return (
    <YStack gap="$8">
      {days.map((day) => (
        <YStack key={day.date} gap="$3" testID={`tide-day-${day.label.toLowerCase()}`}>
          <Eyebrow>{day.label}</Eyebrow>
          {day.rows.map((row) => (
            <TideRowLine key={row.time} row={row} timezone={timezone} />
          ))}
        </YStack>
      ))}
      <Body muted>Heights are relative to mean sea level (OD Malin).</Body>
    </YStack>
  );
}

interface TideBodyProps {
  status: TideTableStatus;
  days: TideDay[];
  timezone: string;
}

function TideBody({ status, days, timezone }: TideBodyProps) {
  if (status === 'no-station') return <Body>There are no tide predictions for this spot.</Body>;
  if (status === 'unavailable') return <Body>Tide predictions are unavailable right now.</Body>;
  if (status === 'loading') return <Body muted>Reading the tide tables…</Body>;
  return <TideTable days={days} timezone={timezone} />;
}

export default function TidesScreen() {
  const spot = appSpot(useSettings().spotId);
  const table = useTideTable(spot.tideStationId);
  const now = useForegroundNow(CLOCK_MS);
  const tides = tidesOf(table);
  const days = tides === undefined ? [] : tideDays(tides, spot.timezone, now);
  const status = tideTableStatus(
    spot.tideStationId !== undefined,
    tides !== undefined,
    table.status === 'error',
    days
  );

  return (
    <Screen>
      <TidesHeader spotName={spot.name} onBack={goBack} />
      <YStack gap="$5" padding="$8" borderRadius="$6" backgroundColor="$surfaceRaised">
        <TideBody status={status} days={days} timezone={spot.timezone} />
        {spot.tideStationId === undefined ? null : (
          <Body
            muted
          >{`Marine Institute predictions for ${tideStationLabel(spot.tideStationId)}.`}</Body>
        )}
      </YStack>
      {spot.tideGaugeId !== undefined ? <LiveTideCard spotId={spot.id} /> : null}
    </Screen>
  );
}
