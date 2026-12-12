import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  ConditionsTimeline,
  HourConditions,
  WidgetTimelineEntry,
} from './conditions-timeline';
import { currentEntry, fetchConditionsTimeline, toTimelineEntries } from './conditions-timeline';

const feature = await loadFeature('./conditions-timeline.feature');

const START = Date.parse('2026-10-20T15:00:00Z');
const HOUR_MS = 60 * 60 * 1000;

function hourAt(index: number, overrides: Partial<HourConditions>): HourConditions {
  const start = START + index * HOUR_MS;
  return {
    time: new Date(start).toISOString().replace('.000Z', 'Z'),
    daylight: true,
    validUntil: new Date(start + HOUR_MS).toISOString(),
    waveHeightM: 0.68,
    wavePeriodS: 4.2,
    waveDirectionDeg: 80,
    windSpeedKmh: 22.6,
    windGustKmh: 30.2,
    windDirectionDeg: 250,
    windState: 'cross-off',
    ...overrides,
  };
}

function timeline(first: Partial<HourConditions>): ConditionsTimeline {
  return {
    schemaVersion: 3,
    spot: { id: 'donabate', name: 'Donabate', irishName: 'Domhnach Bat' },
    generatedAt: new Date(START).toISOString(),
    hours: Array.from({ length: 24 }, (_, index) => hourAt(index, index === 0 ? first : {})),
  };
}

const ADVICE = /\b(GO|MAYBE|FLAT|BLOWN|Téigh|Ciúin|worth|day)\b|Foamie|Longboard|SUP/;

function expectNoAdvice(entry: WidgetTimelineEntry | undefined): void {
  if (entry === undefined) throw new Error('no entry');
  const props: Record<string, unknown> = { ...entry.props };
  for (const field of ['verdict', 'irish', 'board', 'reason', 'verdictColor']) {
    expect(props).not.toHaveProperty(field);
  }
  const text = [entry.props.eyebrow, entry.props.waves, entry.props.wind, entry.props.note];
  for (const line of text) expect(line).not.toMatch(ADVICE);
}

async function failureOf(promise: Promise<unknown>): Promise<string> {
  const failure = await promise.catch((error: unknown) => error);
  return failure instanceof Error ? failure.message : '';
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('A daylight hour shows waves and wind with no verdict', ({ Given, When, Then, And }) => {
    let source: ConditionsTimeline | undefined;
    let entries: WidgetTimelineEntry[] = [];

    Given('a timeline whose first hour has 0.7m waves at 4s and a 23km/h wind', () => {
      source = timeline({});
    });
    When('I turn it into widget entries', () => {
      if (source === undefined) throw new Error('no timeline');
      entries = toTimelineEntries(source);
    });
    Then('the first entry reads "0.7m @ 4s" under "Domhnach Bat"', () => {
      expect(entries[0]?.props.status).toBe('forecast');
      expect(entries[0]?.props.waves).toBe('0.7m @ 4s');
      expect(entries[0]?.props.eyebrow).toBe('Domhnach Bat');
    });
    And('the wind line reads "23km/h WSW cross-off · gusts 30km/h"', () => {
      expect(entries[0]?.props.wind).toBe('23km/h WSW cross-off · gusts 30km/h');
    });
    And('no field carries a verdict, a reason or a board', () => {
      expectNoAdvice(entries[0]);
    });
  });

  Scenario('A large or small sea reads the same way', ({ Given, When, Then, And }) => {
    let source: ConditionsTimeline | undefined;
    let entries: WidgetTimelineEntry[] = [];

    Given('a timeline whose first hour has 0.1m waves', () => {
      source = timeline({ waveHeightM: 0.1 });
    });
    When('I turn it into widget entries', () => {
      if (source === undefined) throw new Error('no timeline');
      entries = toTimelineEntries(source);
    });
    Then('the first entry reads "0.1m @ 4s"', () => {
      expect(entries[0]?.props.waves).toBe('0.1m @ 4s');
    });
    And('no field carries a verdict, a reason or a board', () => {
      expectNoAdvice(entries[0]);
    });
  });

  Scenario(
    'Entries are dated at the start of each hour and labelled in local time',
    ({ Given, When, Then, And }) => {
      let source: ConditionsTimeline | undefined;
      let entries: WidgetTimelineEntry[] = [];

      Given('a timeline whose first hour has 0.7m waves at 4s and a 23km/h wind', () => {
        source = timeline({});
      });
      When('I turn it into widget entries', () => {
        if (source === undefined) throw new Error('no timeline');
        entries = toTimelineEntries(source);
      });
      Then('the timeline ends with an update-needed entry', () => {
        expect(entries).toHaveLength(2);
        expect(entries.at(-1)?.props.status).toBe('unavailable');
        expect((entries[1]?.date.getTime() ?? 0) - (entries[0]?.date.getTime() ?? 0)).toBe(HOUR_MS);
      });
      And('the first entry is dated 15:00 UTC', () => {
        expect(entries[0]?.date.toISOString()).toBe('2026-10-20T15:00:00.000Z');
      });
      And('its footer reads "Donabate · Tue 16:00–17:00"', () => {
        // Irish Standard Time on 20 October: UTC+1.
        expect(entries[0]?.props.footer).toBe('Donabate · Tue 16:00–17:00');
      });
    }
  );

  Scenario('The current entry is the hour that contains now', ({ Given, When, Then }) => {
    let entries: WidgetTimelineEntry[] = [];
    let picked: WidgetTimelineEntry | undefined;

    Given('a timeline whose first hour has 0.7m waves at 4s and a 23km/h wind', () => {
      entries = toTimelineEntries(timeline({}));
    });
    When('I pick the entry for 16:40 UTC', () => {
      picked = currentEntry(entries, Date.parse('2026-10-20T16:40:00Z'));
    });
    Then('the picked entry is dated 16:00 UTC', () => {
      expect(picked?.date.toISOString()).toBe('2026-10-20T16:00:00.000Z');
    });
  });

  Scenario('A schema version 2 verdict response is rejected', ({ Given, When, Then }) => {
    let fetchImpl: typeof fetch = fetch;
    let failure = '';

    Given('an endpoint that returns a version 2 timeline with a GO verdict', () => {
      const v2 = {
        ...timeline({}),
        schemaVersion: 2,
        hours: [{ ...hourAt(0, {}), verdict: 'go', board: 'foamie', reason: 'worth going' }],
      };
      fetchImpl = async () => new Response(JSON.stringify(v2), { status: 200 });
    });
    When('the widget fetches the timeline', async () => {
      failure = await failureOf(
        fetchConditionsTimeline('https://worker.test/conditions', fetchImpl)
      );
    });
    Then('the fetch fails with "unexpected response shape"', () => {
      expect(failure).toContain('unexpected response shape');
    });
  });

  Scenario('A malformed response is rejected', ({ Given, When, Then }) => {
    let fetchImpl: typeof fetch = fetch;
    let failure = '';

    Given('an endpoint that returns hours without wave or wind numbers', () => {
      const body = { ...timeline({}), hours: [{ time: '2026-10-20T15:00:00Z', daylight: true }] };
      fetchImpl = async () => new Response(JSON.stringify(body), { status: 200 });
    });
    When('the widget fetches the timeline', async () => {
      failure = await failureOf(
        fetchConditionsTimeline('https://worker.test/conditions', fetchImpl)
      );
    });
    Then('the fetch fails with "unexpected response shape"', () => {
      expect(failure).toContain('unexpected response shape');
    });
  });

  Scenario('A stalled endpoint times out', ({ Given, When, Then }) => {
    let fetchImpl: typeof fetch = fetch;
    let failure: unknown;

    Given('an endpoint that never responds', () => {
      fetchImpl = (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        });
    });
    When('the widget fetches the timeline with a 20ms timeout', async () => {
      failure = await fetchConditionsTimeline(
        'https://worker.test/conditions',
        fetchImpl,
        20
      ).catch((error: unknown) => error);
    });
    Then('the fetch fails with "no response within 20ms"', () => {
      expect(failure instanceof Error ? failure.message : '').toContain('no response within 20ms');
    });
  });

  Scenario('An endpoint that stalls after its headers times out', ({ Given, When, Then }) => {
    let fetchImpl: typeof fetch = fetch;
    let failure: unknown;

    Given('an endpoint that sends headers and then never finishes the body', () => {
      fetchImpl = async (_input, init) => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('{"spot":'));
            init?.signal?.addEventListener('abort', () => controller.error(new Error('aborted')));
          },
        });
        return new Response(body, { status: 200 });
      };
    });
    When('the widget fetches the timeline with a 20ms timeout', async () => {
      failure = await fetchConditionsTimeline(
        'https://worker.test/conditions',
        fetchImpl,
        20
      ).catch((error: unknown) => error);
    });
    Then('the fetch fails with "no response within 20ms"', () => {
      expect(failure instanceof Error ? failure.message : '').toContain('no response within 20ms');
    });
  });
});
