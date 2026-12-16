import { Pressable } from 'react-native';

import { Link, router } from 'expo-router';

import { Text, XStack, YStack } from '@tonnta/ui';

import { Heading, Screen } from '@/components/screen';
import { APP_SPOTS, spotPlace } from '@/lib/settings';
import { updateSettings, useSettings } from '@/lib/settings-store';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

interface SpotsHeaderProps {
  onBack: () => void;
}

function SpotsHeader({ onBack }: SpotsHeaderProps) {
  return (
    <YStack gap="$3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to the surf"
        testID="spots-back"
        hitSlop={12}
        onPress={onBack}
      >
        <Text fontFamily="$body" fontSize="$4" fontWeight="600" color="$accent">
          ← Surf
        </Text>
      </Pressable>
      <Heading>Spots</Heading>
      <Link href="/map" asChild>
        <Pressable accessibilityRole="link" hitSlop={8}>
          <Text fontFamily="$body" fontSize="$5" fontWeight="600" color="$accent">
            Explore Ireland on the map →
          </Text>
        </Pressable>
      </Link>
    </YStack>
  );
}

interface SpotListProps {
  selectedId: string;
  onSelect: (spotId: string) => void;
}

function SpotList({ selectedId, onSelect }: SpotListProps) {
  return (
    <YStack gap="$3" accessibilityRole="radiogroup">
      {APP_SPOTS.map((spot) => {
        const selected = spot.id === selectedId;
        return (
          <Pressable
            key={spot.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, selected }}
            accessibilityLabel={`${spot.name}, ${spot.region}`}
            testID={`spot-${spot.id}`}
            onPress={() => {
              onSelect(spot.id);
            }}
          >
            <XStack
              alignItems="center"
              gap="$5"
              padding="$6"
              borderRadius="$4"
              borderWidth={2}
              borderColor={selected ? '$accent' : 'transparent'}
              backgroundColor="$surfaceRaised"
            >
              <YStack flex={1} gap="$1">
                <Text fontFamily="$body" fontSize="$5" fontWeight="600" color="$color">
                  {spot.name}
                </Text>
                <Text fontFamily="$body" fontSize="$3" color="$colorMuted">
                  {spotPlace(spot)}
                </Text>
              </YStack>
              {selected ? (
                <Text fontFamily="$body" fontSize="$3" fontWeight="600" color="$accent">
                  Showing
                </Text>
              ) : null}
            </XStack>
          </Pressable>
        );
      })}
    </YStack>
  );
}

export default function SpotsScreen() {
  const { spotId } = useSettings();
  return (
    <Screen>
      <SpotsHeader onBack={goBack} />
      <SpotList
        selectedId={spotId}
        onSelect={(next) => {
          updateSettings({ spotId: next });
          goBack();
        }}
      />
    </Screen>
  );
}
