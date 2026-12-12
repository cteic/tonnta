import { useEffect, useState } from 'react';

import { Platform, Pressable } from 'react-native';

import { useURL } from 'expo-linking';
import { Link } from 'expo-router';

import { DEFAULT_SPOT_ID } from '@tonnta/data';
import { Text, XStack, YStack } from '@tonnta/ui';

import { BuoyCard } from '@/components/buoy-card';
import { LiveTideCard } from '@/components/live-tide-card';
import { NativeSurfForecast } from '@/components/native-surf-forecast';
import { OutlookView } from '@/components/outlook-view';
import { Body, Eyebrow, Screen } from '@/components/screen';
import { useAnalytics } from '@/lib/analytics';
import { outlookViewed } from '@/lib/analytics-events';
import { discForSky, E2E_BUILD, nextDiscClock, pinSkyClock, skyFromUrl } from '@/lib/e2e-clock';
import { appSpot, spotTitle } from '@/lib/settings';
import { useSettings } from '@/lib/settings-store';
import { useBuoy } from '@/lib/use-buoy';
import type { BuoyState } from '@/lib/use-buoy';
import type { OutlookState } from '@/lib/use-spot-outlook';
import { useSpotOutlook } from '@/lib/use-spot-outlook';

/** Native v1 is Donabate surf facts only: no swim mode, diary, Pro or spot pages. */
const IS_NATIVE = Platform.OS !== 'web';

const NAV_LINKS: { href: '/log' | '/pro' | '/s/donabate'; label: string }[] = [
  { href: '/log', label: 'Loga' },
  { href: '/pro', label: 'Pro' },
  { href: '/s/donabate', label: 'Spot' },
];

type Mode = 'surf' | 'swim';

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'surf', label: 'Tonn · surf' },
  { mode: 'swim', label: 'Snámh · swim' },
];

interface ModeToggleProps {
  mode: Mode;
  onChange: (mode: Mode) => void;
}

function ModeToggle({ mode, onChange }: ModeToggleProps) {
  return (
    <XStack
      alignSelf="flex-start"
      padding="$1"
      borderRadius="$7"
      backgroundColor="$surfaceRaised"
      accessibilityRole="tablist"
    >
      {MODES.map((option) => {
        const selected = option.mode === mode;
        return (
          <Pressable
            key={option.mode}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            testID={`mode-${option.mode}`}
            onPress={() => onChange(option.mode)}
          >
            <XStack
              paddingHorizontal="$6"
              paddingVertical="$3"
              borderRadius="$7"
              backgroundColor={selected ? '$accent' : 'transparent'}
            >
              <Text
                fontFamily="$body"
                fontSize="$3"
                fontWeight="600"
                color={selected ? '$background' : '$color'}
              >
                {option.label}
              </Text>
            </XStack>
          </Pressable>
        );
      })}
    </XStack>
  );
}

interface OutlookBodyProps {
  state: OutlookState;
  mode: Mode;
  buoyState: BuoyState;
}

function OutlookBody({ state, mode, buoyState }: OutlookBodyProps) {
  // Surf shows the same facts screen on every platform, the web build included.
  if (mode === 'surf') {
    const outlook = state.status === 'ready' ? state.outlook : state.previous;
    if (outlook !== undefined) {
      return (
        <NativeSurfForecast
          outlook={outlook}
          refreshFailed={state.status === 'error'}
          buoyState={buoyState}
        />
      );
    }
    if (state.status === 'error') return <Body>The surf forecast is unavailable right now.</Body>;
  }
  if (state.status === 'loading') {
    return <Body muted>Reading the sea…</Body>;
  }
  if (state.status === 'error') {
    return (
      <YStack gap="$3">
        <Body>The wave forecast is unavailable right now.</Body>
        <Body muted>{state.message}</Body>
      </YStack>
    );
  }
  return <OutlookView outlook={state.outlook} />;
}

/** In an end-to-end build, `tonnta://?sky=night` or `?sky=day` shows that sky at any hour. */
function useE2eSky(latitude: number, longitude: number) {
  // The raw link, not the route params: Expo Router drops the query of a link to the root.
  const sky = skyFromUrl(useURL());
  useEffect(() => {
    const disc = discForSky(sky);
    if (!E2E_BUILD || disc === undefined) return;
    pinSkyClock(nextDiscClock(Date.now(), latitude, longitude, disc));
  }, [sky, latitude, longitude]);
}

export default function HomeScreen() {
  const { spotId } = useSettings();
  // Native follows the spot chosen in Spots; the web build keeps the launch spot.
  const spot = appSpot(IS_NATIVE ? spotId : DEFAULT_SPOT_ID);
  useE2eSky(spot.latitude, spot.longitude);
  const state = useSpotOutlook(spot.id);
  const buoyState = useBuoy(IS_NATIVE ? spot.buoyStationId : undefined);
  const [mode, setMode] = useState<Mode>('surf');
  const { track } = useAnalytics();
  const outlook = state.status === 'ready' ? state.outlook : undefined;

  useEffect(() => {
    if (outlook === undefined) return;
    track(
      'outlook_viewed',
      Platform.OS === 'web' ? outlookViewed(outlook) : { spot: outlook.spot.id }
    );
  }, [outlook, track]);

  return (
    <Screen>
      <XStack justifyContent="space-between" alignItems="flex-end" flexWrap="wrap" gap="$5">
        <YStack gap="$1">
          <Text
            fontFamily="$display"
            fontSize="$3"
            fontWeight="600"
            letterSpacing={-0.5}
            color="$color"
          >
            Tonnta
          </Text>
          {IS_NATIVE ? (
            <Link href="/spots" asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Spot: ${spot.name}`}
                accessibilityHint="Choose another spot"
                testID="open-spots"
                hitSlop={8}
              >
                <XStack alignItems="center" gap="$3">
                  <Eyebrow>{spotTitle(spot)}</Eyebrow>
                  <Text fontFamily="$body" fontSize="$2" fontWeight="600" color="$accent">
                    Change
                  </Text>
                </XStack>
              </Pressable>
            </Link>
          ) : (
            <Eyebrow>{spotTitle(spot)}</Eyebrow>
          )}
        </YStack>
        {IS_NATIVE ? (
          <Link href="/settings" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              testID="open-settings"
              hitSlop={12}
            >
              <Text fontFamily="$body" fontSize="$4" fontWeight="600" color="$accent">
                Settings
              </Text>
            </Pressable>
          </Link>
        ) : (
          <XStack gap="$7">
            {NAV_LINKS.map((link) => (
              <Link key={link.href} href={link.href}>
                <Text fontFamily="$body" fontSize="$4" fontWeight="600" color="$accent">
                  {link.label}
                </Text>
              </Link>
            ))}
          </XStack>
        )}
      </XStack>

      {IS_NATIVE ? null : <ModeToggle mode={mode} onChange={setMode} />}
      <OutlookBody state={state} mode={IS_NATIVE ? 'surf' : mode} buoyState={buoyState} />
      {spot.tideGaugeId !== undefined ? <LiveTideCard spotId={spot.id} /> : null}
      {IS_NATIVE && spot.tideStationId !== undefined ? (
        <Link href="/tides" asChild>
          <Pressable accessibilityRole="button" testID="open-tides" hitSlop={8}>
            <Text fontFamily="$body" fontSize="$4" fontWeight="600" color="$accent">
              Today's and tomorrow's tide times →
            </Text>
          </Pressable>
        </Link>
      ) : null}
      {IS_NATIVE && spot.buoyStationId !== undefined ? (
        <BuoyCard spotId={spot.id} state={buoyState} />
      ) : null}
    </Screen>
  );
}
