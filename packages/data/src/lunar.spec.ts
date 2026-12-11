import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { describe, expect, it } from 'vitest';

import type { MoonPhase } from './lunar';
import {
  MOON_CRATERS,
  moonCraterCircles,
  moonLitFraction,
  moonLitPath,
  moonLitShape,
  moonPhase,
  moonPhaseLabel,
  SYNODIC_MONTH_DAYS,
} from './lunar';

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

  Scenario("The sky names a quarter moon as tonight's phase", ({ Given, When, Then }) => {
    let words = '';
    Given('the clock reads 2024-01-18T03:52:00Z at Donabate', () => undefined);
    When("I name tonight's moon", () => {
      words = moonPhaseLabel(moonPhase(new Date('2024-01-18T03:52:00Z'), latitudeOf('Donabate')));
    });
    Then(`the words read "Tonight's moon is at first quarter."`, () => {
      expect(words).toBe("Tonight's moon is at first quarter.");
    });
  });

  Scenario("The sky names a new moon as tonight's phase", ({ Given, When, Then }) => {
    let words = '';
    Given('the clock reads 2024-01-11T11:57:00Z at Donabate', () => undefined);
    When("I name tonight's moon", () => {
      words = moonPhaseLabel(moonPhase(new Date('2024-01-11T11:57:00Z'), latitudeOf('Donabate')));
    });
    Then(`the words read "Tonight's moon is new."`, () => {
      expect(words).toBe("Tonight's moon is new.");
    });
  });
});

function phaseAt(ageDays: number, litSide: 'left' | 'right'): MoonPhase {
  const illumination = (1 - Math.cos((2 * Math.PI * ageDays) / SYNODIC_MONTH_DAYS)) / 2;
  return { ageDays, illumination, waxing: litSide === 'right', name: 'new', litSide };
}

describe('moonLitShape', () => {
  const R = 20;
  const AGES = [1, 3, 5, 7.4, 9, 11, 13, 16, 18, 20, 22.1, 24, 26, 28.5];

  it.each(AGES)('covers the lit fraction of the face at %s days', (ageDays) => {
    const phase = phaseAt(ageDays, 'right');

    expect(moonLitFraction(moonLitShape(R, phase), R)).toBeCloseTo(phase.illumination, 2);
  });

  it.each(['left', 'right'] as const)('lights the %s side when the phase says so', (side) => {
    const shape = moonLitShape(R, phaseAt(5, side));

    expect(shape).toMatchObject({ kind: 'partial', litSide: side });
  });

  it('keeps a crescent under half lit and a gibbous moon over half', () => {
    expect(moonLitFraction(moonLitShape(R, phaseAt(3, 'right')), R)).toBeLessThan(0.5);
    expect(moonLitFraction(moonLitShape(R, phaseAt(11, 'right')), R)).toBeGreaterThan(0.5);
  });

  it('makes the line between light and shadow straight at a quarter', () => {
    const shape = moonLitShape(R, phaseAt(SYNODIC_MONTH_DAYS / 4, 'right'));

    expect(shape.kind === 'partial' ? shape.terminatorRx : undefined).toBeCloseTo(0, 6);
  });

  it('draws nothing at new moon and the whole disc at full', () => {
    expect(moonLitShape(R, phaseAt(0, 'right'))).toEqual({ kind: 'dark' });
    expect(moonLitShape(R, phaseAt(SYNODIC_MONTH_DAYS / 2, 'right'))).toEqual({ kind: 'full' });
  });
});

describe('moonLitPath', () => {
  it('runs between the top and bottom of the disc for a partly lit moon', () => {
    const path = moonLitPath(50, 50, 20, phaseAt(5, 'right'));

    expect(path).toContain('50 30');
    expect(path).toContain('50 70');
  });
});

describe('moonCraterCircles', () => {
  it('scales every crater with the moon and keeps it inside the disc', () => {
    const circles = moonCraterCircles(50, 50, 20);

    expect(circles).toHaveLength(MOON_CRATERS.length);
    for (const circle of circles) {
      expect(Math.hypot(circle.cx - 50, circle.cy - 50) + circle.r).toBeLessThanOrEqual(20);
    }
  });
});

describe('moonPhase', () => {
  it('keeps the age inside one cycle for dates before the reference new moon', () => {
    const phase = moonPhase(new Date('1990-06-01T00:00:00Z'));

    expect(phase.ageDays).toBeGreaterThanOrEqual(0);
    expect(phase.ageDays).toBeLessThan(SYNODIC_MONTH_DAYS);
  });
});
