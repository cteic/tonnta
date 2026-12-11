import type { ReactNode } from 'react';

import { Linking, Pressable } from 'react-native';

import * as Application from 'expo-application';
import { router } from 'expo-router';
import * as Updates from 'expo-updates';

import { Text, XStack, YStack } from '@tonnta/ui';

import { Body, Eyebrow, Heading, Screen } from '@/components/screen';
import {
  CONTACT_EMAIL,
  DATA_SOURCES,
  LEGAL_LINKS,
  THEME_PREFERENCES,
  versionLabel,
} from '@/lib/settings';
import type { ThemePreference } from '@/lib/settings';
import { updateSettings, useSettings } from '@/lib/settings-store';

interface SectionProps {
  title: string;
  children: ReactNode;
}

function Section({ title, children }: SectionProps) {
  return (
    <YStack gap="$5" padding="$8" borderRadius="$6" backgroundColor="$surfaceRaised">
      <Eyebrow>{title}</Eyebrow>
      {children}
    </YStack>
  );
}

interface LinkRowProps {
  label: string;
  url: string;
  testID: string;
}

function LinkRow({ label, url, testID }: LinkRowProps) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Opens in your browser"
      testID={testID}
      onPress={() => {
        void Linking.openURL(url);
      }}
    >
      <Text fontFamily="$body" fontSize="$5" fontWeight="600" color="$accent">
        {label}
      </Text>
    </Pressable>
  );
}

interface ThemeOptionsProps {
  selected: ThemePreference;
  onChange: (theme: ThemePreference) => void;
}

function ThemeOptions({ selected, onChange }: ThemeOptionsProps) {
  return (
    <YStack gap="$3" accessibilityRole="radiogroup">
      {THEME_PREFERENCES.map((option) => (
        <ThemeOption
          key={option.value}
          label={option.label}
          description={option.description}
          value={option.value}
          selected={option.value === selected}
          onChange={onChange}
        />
      ))}
    </YStack>
  );
}

interface ThemeOptionProps {
  label: string;
  description: string;
  value: ThemePreference;
  selected: boolean;
  onChange: (theme: ThemePreference) => void;
}

function ThemeOption({ label, description, value, selected, onChange }: ThemeOptionProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected }}
      accessibilityLabel={`${label}. ${description}`}
      testID={`theme-${value}`}
      onPress={() => {
        onChange(value);
      }}
    >
      <XStack
        alignItems="center"
        gap="$5"
        padding="$5"
        borderRadius="$4"
        borderWidth={2}
        borderColor={selected ? '$accent' : 'transparent'}
        backgroundColor="$background"
      >
        <YStack
          width={18}
          height={18}
          borderRadius={9}
          borderWidth={2}
          borderColor={selected ? '$accent' : '$colorMuted'}
          alignItems="center"
          justifyContent="center"
        >
          {selected ? (
            <YStack width={8} height={8} borderRadius={4} backgroundColor="$accent" />
          ) : null}
        </YStack>
        <YStack flex={1} gap="$1">
          <Text fontFamily="$body" fontSize="$5" fontWeight="600" color="$color">
            {label}
          </Text>
          <Text fontFamily="$body" fontSize="$3" color="$colorMuted">
            {description}
          </Text>
        </YStack>
      </XStack>
    </Pressable>
  );
}

function ThemeChoice() {
  const { theme } = useSettings();
  return (
    <ThemeOptions
      selected={theme}
      onChange={(next) => {
        updateSettings({ theme: next });
      }}
    />
  );
}

interface SettingsHeaderProps {
  onBack: () => void;
}

function SettingsHeader({ onBack }: SettingsHeaderProps) {
  return (
    <YStack gap="$3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to the surf"
        testID="settings-back"
        hitSlop={12}
        onPress={onBack}
      >
        <Text fontFamily="$body" fontSize="$4" fontWeight="600" color="$accent">
          ← Surf
        </Text>
      </Pressable>
      <Heading>Settings</Heading>
    </YStack>
  );
}

function DataSourcesSection() {
  return (
    <Section title="Data sources">
      {DATA_SOURCES.map((source) => (
        <YStack key={source.name} gap="$1" testID={`source-${source.name}`}>
          <Text fontFamily="$body" fontSize="$5" fontWeight="600" color="$color">
            {source.name}
          </Text>
          <Body muted>{`${source.use}. Licensed ${source.licence}.`}</Body>
        </YStack>
      ))}
      <Body muted>
        Tonnta shows these figures as the sources publish them. It gives no advice and makes no
        safety call.
      </Body>
    </Section>
  );
}

function AboutSection() {
  return (
    <Section title="About">
      {LEGAL_LINKS.map((link) => (
        <LinkRow
          key={link.url}
          label={link.label}
          url={link.url}
          testID={`link-${link.label.toLowerCase().replaceAll(' ', '-')}`}
        />
      ))}
      <LinkRow
        label={`Email ${CONTACT_EMAIL}`}
        url={`mailto:${CONTACT_EMAIL}`}
        testID="link-contact"
      />
    </Section>
  );
}

interface VersionLineProps {
  version: string;
}

function VersionLine({ version }: VersionLineProps) {
  return (
    <Text
      testID="app-version"
      fontFamily="$mono"
      fontSize="$2"
      color="$colorMuted"
      textAlign="center"
    >
      {`Tonnta ${version}`}
    </Text>
  );
}

export default function SettingsScreen() {
  const version = versionLabel({
    appVersion: Application.nativeApplicationVersion,
    buildNumber: Application.nativeBuildVersion,
    updateId: Updates.updateId,
    isEmbeddedLaunch: Updates.isEmbeddedLaunch,
  });
  return (
    <Screen>
      <SettingsHeader
        onBack={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/');
        }}
      />
      <Section title="Appearance">
        <ThemeChoice />
      </Section>
      <DataSourcesSection />
      <AboutSection />
      <VersionLine version={version} />
    </Screen>
  );
}
