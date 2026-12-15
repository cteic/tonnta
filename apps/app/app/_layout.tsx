import { Platform, useColorScheme } from 'react-native';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors, tamaguiConfig, TamaguiProvider, Theme } from '@tonnta/ui';

import '@/e2e/fixture-switch';

import { AnalyticsProvider } from '@/lib/analytics';
import { resolveTheme, statusBarStyleFor } from '@/lib/settings';
import { useSettings } from '@/lib/settings-store';

/**
 * Root layout: Tamagui provider over a headerless native stack. On web the
 * base CSS is emitted once by app/+html.tsx, so runtime injection is off.
 */
export default function RootLayout() {
  const { theme: preference } = useSettings();
  const theme = resolveTheme(preference, useColorScheme());
  return (
    <AnalyticsProvider>
      <TamaguiProvider
        config={tamaguiConfig}
        defaultTheme="dawn"
        disableInjectCSS={Platform.OS === 'web'}
      >
        <Theme name={theme}>
          <StatusBar style={statusBarStyleFor(theme)} />
          <Stack
            screenOptions={{
              headerShown: false,
              statusBarStyle: statusBarStyleFor(theme),
              contentStyle: {
                backgroundColor: theme === 'day' ? colors.fog : colors.harbour,
              },
            }}
          />
        </Theme>
      </TamaguiProvider>
    </AnalyticsProvider>
  );
}
