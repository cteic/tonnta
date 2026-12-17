import { describe, expect, it } from 'vitest';

import { config } from '../tamagui.config';

/**
 * Theme roles and spacing as Tamagui 2 resolved them, frozen before the move to
 * Tamagui 3. The upgrade must not change what any screen paints.
 */
const ROLES_BEFORE_TAMAGUI_3 = {
  // role: [dawn, day]
  background: ['#0C1B22', '#E8ECEB'],
  surface: ['#122630', '#F4F6F5'],
  surfaceRaised: ['#1A343F', '#FFFFFF'],
  border: ['#22404C', '#D5DDDC'],
  borderStrong: ['#31525F', '#B9C6C5'],
  color: ['#E8ECEB', '#0C1B22'],
  colorMuted: ['#A9BDBF', '#3E5C66'],
  colorSubtle: ['#6E8A90', '#64808A'],
  accent: ['#E8A33D', '#8F5F17'],
  accentContrast: ['#0C1B22', '#FFFFFF'],
  positive: ['#8FC1B5', '#4E8577'],
  danger: ['#C4553B', '#A33F28'],
  goBg: ['#123229', '#E3F0EB'],
  maybeBg: ['#20323A', '#E7EDEF'],
  blownBg: ['#331F1A', '#F4E6E2'],
  seaFlat: ['#9FB8B3', '#9FB8B3'],
  seaClean: ['#5E9A8C', '#5E9A8C'],
  seaMarginal: ['#557D86', '#557D86'],
  seaBlown: ['#4A5A61', '#4A5A61'],
  seaBase: ['#0E2129', '#9FB8B3'],
} as const;

const SPACE_BEFORE_TAMAGUI_3 = [0, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 80];
const RADIUS_BEFORE_TAMAGUI_3 = [0, 3, 4, 6, 7, 9, 10, 20];

function resolved(value: unknown): unknown {
  if (typeof value === 'object' && value !== null && 'val' in value) {
    return value.val;
  }
  return value;
}

function themeValue(themeName: 'dawn' | 'day', role: string): unknown {
  const theme: Record<string, unknown> = config.themes[themeName];
  return resolved(theme[role]);
}

function tokenScale(group: Record<string, unknown>, steps: number): unknown[] {
  return Array.from({ length: steps }, (_, step) => resolved(group[String(step)]));
}

describe('Tamagui config', () => {
  it.each(Object.entries(ROLES_BEFORE_TAMAGUI_3))(
    'paints the %s role as it did before Tamagui 3',
    (role, [dawn, day]) => {
      expect(themeValue('dawn', role)).toBe(dawn);
      expect(themeValue('day', role)).toBe(day);
    }
  );

  it('keeps the space and radius scales', () => {
    expect(tokenScale(config.tokens.space, SPACE_BEFORE_TAMAGUI_3.length)).toEqual(
      SPACE_BEFORE_TAMAGUI_3
    );
    expect(tokenScale(config.tokens.radius, RADIUS_BEFORE_TAMAGUI_3.length)).toEqual(
      RADIUS_BEFORE_TAMAGUI_3
    );
  });
});
