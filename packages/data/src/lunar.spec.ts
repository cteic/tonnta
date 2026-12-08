import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { describe, expect, it } from 'vitest';

import type { MoonPhase } from './lunar';
import { moonLitPath, moonPhase, SYNODIC_MONTH_DAYS } from './lunar';

const feature = await loadFeature('./lunar.feature');

const LATITUDES: Record<string, number> = { Donabate: 53.487, Sydney: -33.868 };

function latitudeOf(place: string): number {
  const latitude = LATITUDES[place];
  if (latitude === undefined) {
    throw new Error(`No latitude for ${place}`);
  }
  return latitude;
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('The new moon of 11 January 2024 is dark', ({ Given, When, Then, And }) => {
    let phase: MoonPhase | undefined;
    Given('the clock reads 2024-01-11T11:57:00Z at Donabate', () => undefined);
    When('I compute the moon phase', () => {
      phase = moonPhase(new Date('2024-01-11T11:57:00Z'), latitudeOf('Donabate'));
    });
    Then('the moon is new', () => {
      expect(phase?.name).toBe('new');
    });
    And('almost none of its face is lit', () => {
      expect(phase?.illumination).toBeLessThan(0.01);
    });
  });

  Scenario('The full moon of 25 January 2024 is fully lit', ({ Given, When, Then, And }) => {
    let phase: MoonPhase | undefined;
    Given('the clock reads 2024-01-25T17:54:00Z at Donabate', () => undefined);
    When('I compute the moon phase', () => {
      phase = moonPhase(new Date('2024-01-25T17:54:00Z'), latitudeOf('Donabate'));
    });
    Then('the moon is full', () => {
      expect(phase?.name).toBe('full');
    });
    And('almost all of its face is lit', () => {
      expect(phase?.illumination).toBeGreaterThan(0.99);
    });
  });

  Scenario('A waxing moon in Ireland is lit on the right', ({ Given, When, Then, And }) => {
    let phase: MoonPhase | undefined;
    Given('the clock reads 2024-01-18T03:52:00Z at Donabate', () => undefined);
    When('I compute the moon phase', () => {
      phase = moonPhase(new Date('2024-01-18T03:52:00Z'), latitudeOf('Donabate'));
    });
    Then('the moon is at first quarter', () => {
      expect(phase?.name).toBe('first quarter');
      expect(phase?.waxing).toBe(true);
    });
    And('the lit side is the right', () => {
      expect(phase?.litSide).toBe('right');
    });
  });

  Scenario('A waning moon in Ireland is lit on the left', ({ Given, When, Then, And }) => {
    let phase: MoonPhase | undefined;
    Given('the clock reads 2024-02-02T23:18:00Z at Donabate', () => undefined);
    When('I compute the moon phase', () => {
      phase = moonPhase(new Date('2024-02-02T23:18:00Z'), latitudeOf('Donabate'));
    });
    Then('the moon is at last quarter', () => {
      expect(phase?.name).toBe('last quarter');
      expect(phase?.waxing).toBe(false);
    });
    And('the lit side is the left', () => {
      expect(phase?.litSide).toBe('left');
    });
  });

  Scenario(
    'South of the equator the same moon is lit on the other side',
    ({ Given, When, Then, And }) => {
      let phase: MoonPhase | undefined;
      Given('the clock reads 2024-01-18T03:52:00Z at Sydney', () => undefined);
      When('I compute the moon phase', () => {
        phase = moonPhase(new Date('2024-01-18T03:52:00Z'), latitudeOf('Sydney'));
      });
      Then('the moon is at first quarter', () => {
        expect(phase?.name).toBe('first quarter');
      });
      And('the lit side is the left', () => {
        expect(phase?.litSide).toBe('left');
      });
    }
  );

  Scenario('A new moon draws no lit shape', ({ Given, When, Then }) => {
    let path = 'not drawn';
    Given('the clock reads 2024-01-11T11:57:00Z at Donabate', () => undefined);
    When('I draw the lit part of the moon', () => {
      path = moonLitPath(50, 50, 20, moonPhase(new Date('2024-01-11T11:57:00Z'), 53.487));
    });
    Then('the shape is empty', () => {
      expect(path).toBe('');
    });
  });
});

function phaseAt(ageDays: number, litSide: 'left' | 'right'): MoonPhase {
  const illumination = (1 - Math.cos((2 * Math.PI * ageDays) / SYNODIC_MONTH_DAYS)) / 2;
  return { ageDays, illumination, waxing: litSide === 'right', name: 'new', litSide };
}

describe('moonLitPath', () => {
  it('draws the outer edge on the lit side and a terminator that bulges the same way for a crescent', () => {
    const path = moonLitPath(50, 50, 20, phaseAt(3, 'right'));

    expect(path).toMatch(/^M 50 30 A 20 20 0 0 1 50 70 A [\d.]+ 20 0 0 0 50 30 Z$/);
  });

  it('bulges the terminator into the dark side for a gibbous moon', () => {
    const path = moonLitPath(50, 50, 20, phaseAt(11, 'right'));

    expect(path).toMatch(/A [\d.]+ 20 0 0 1 50 30 Z$/);
  });

  it('mirrors both arcs for a moon lit on the left', () => {
    const path = moonLitPath(50, 50, 20, phaseAt(26, 'left'));

    expect(path).toMatch(/^M 50 30 A 20 20 0 0 0 50 70 A [\d.]+ 20 0 0 1 50 30 Z$/);
  });

  it('draws a whole circle at full moon', () => {
    expect(moonLitPath(50, 50, 20, phaseAt(SYNODIC_MONTH_DAYS / 2, 'right'))).toBe(
      'M 50 30 A 20 20 0 1 1 50 70 A 20 20 0 1 1 50 30 Z'
    );
  });

  it('makes a quarter moon a straight line down the middle', () => {
    const path = moonLitPath(50, 50, 20, phaseAt(SYNODIC_MONTH_DAYS / 4, 'right'));

    expect(path).toContain('A 0.00 20');
  });

  it('keeps the age inside one cycle for dates before the reference new moon', () => {
    const phase = moonPhase(new Date('1990-06-01T00:00:00Z'));

    expect(phase.ageDays).toBeGreaterThanOrEqual(0);
    expect(phase.ageDays).toBeLessThan(SYNODIC_MONTH_DAYS);
  });
});
