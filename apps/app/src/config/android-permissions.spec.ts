import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';

const feature = await loadFeature('./android-permissions.feature');

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function blockedPermissions(): string[] {
  const path = fileURLToPath(new URL('../../app.json', import.meta.url));
  const config: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const expo = isRecord(config) ? config.expo : undefined;
  const android = isRecord(expo) ? expo.android : undefined;
  const blocked = isRecord(android) ? android.blockedPermissions : undefined;
  return Array.isArray(blocked)
    ? blocked.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('The app blocks permissions it never uses', ({ Given, Then, And }) => {
    let blocked: string[] = [];
    Given('the app config', () => {
      blocked = blockedPermissions();
    });
    Then('it blocks drawing over other apps', () => {
      expect(blocked).toContain('android.permission.SYSTEM_ALERT_WINDOW');
    });
    And('it blocks reading and writing shared storage', () => {
      expect(blocked).toContain('android.permission.READ_EXTERNAL_STORAGE');
      expect(blocked).toContain('android.permission.WRITE_EXTERNAL_STORAGE');
    });
  });
});
