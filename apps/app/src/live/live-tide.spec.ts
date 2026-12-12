import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { LiveTideState, SpotConnection, SpotLiveTide } from './live-tide';
import {
  applyLiveMessage,
  applySpotLiveMessage,
  connectionFor,
  EMPTY_LIVE_TIDE,
  formatLevel,
  formatSince,
  liveTideFor,
} from './live-tide';
import type { SseMessage, SseParser } from './sse';
import { createSseParser } from './sse';

const feature = await loadFeature('./live-tide.feature');

const START = Date.parse('2026-10-20T15:10:00Z');
const STEP_MS = 5 * 60 * 1000;

function readings(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    time: new Date(START + index * STEP_MS).toISOString().replace('.000Z', 'Z'),
    levelM: Number((0.2 + index * 0.02).toFixed(3)),
  }));
}

function snapshotMessage(count: number): SseMessage {
  return {
    event: 'snapshot',
    data: JSON.stringify({ gauge: 'Skerries Harbour', readings: readings(count), trend: 'rising' }),
  };
}

const STREAM =
  'retry: 5000\n\n' +
  'event: snapshot\nid: 2026-10-20T16:10:00Z\n' +
  `data: ${JSON.stringify({ gauge: 'Skerries Harbour', readings: readings(2), trend: null })}\n\n` +
  ': ping\n\n' +
  'event: reading\r\nid: 2026-10-20T16:15:00Z\r\n' +
  'data: {"time":"2026-10-20T16:15:00Z","levelM":0.44,"trend":"rising"}\r\n\r\n';

describeFeature(feature, ({ Scenario }) => {
  Scenario('Events split across network chunks are reassembled', ({ Given, When, Then, And }) => {
    const messages: SseMessage[] = [];
    let parser: SseParser | undefined;
    let chunks: string[] = [];
    Given('a stream that arrives in three arbitrary chunks', () => {
      // Cut inside a field name and between the \r and \n of a line ending.
      const cutA = STREAM.indexOf('snap') + 2;
      const cutB = STREAM.indexOf('\r\n') + 1;
      chunks = [STREAM.slice(0, cutA), STREAM.slice(cutA, cutB), STREAM.slice(cutB)];
    });
    When('the parser reads them', () => {
      parser = createSseParser((message) => messages.push(message));
      for (const chunk of chunks) parser.push(chunk);
    });
    Then('it dispatches one snapshot event and one reading event', () => {
      expect(messages.map((message) => message.event)).toEqual(['snapshot', 'reading']);
      expect(JSON.parse(messages[1]?.data ?? '{}')).toEqual({
        time: '2026-10-20T16:15:00Z',
        levelM: 0.44,
        trend: 'rising',
      });
    });
    And("it remembers the server's retry interval and last event id", () => {
      expect(parser?.retryMs()).toBe(5000);
      expect(parser?.lastEventId()).toBe('2026-10-20T16:15:00Z');
    });
  });

  Scenario('Comments and heartbeats dispatch nothing', ({ Given, When, Then }) => {
    const messages: SseMessage[] = [];
    let stream = '';
    Given('a stream of only heartbeat comments', () => {
      stream = ': ping\n\n: ping\n\n';
    });
    When('the parser reads it', () => {
      createSseParser((message) => messages.push(message)).push(stream);
    });
    Then('no events are dispatched', () => {
      expect(messages).toHaveLength(0);
    });
  });

  Scenario('A snapshot replaces the state with the last hour', ({ Given, When, Then, And }) => {
    let state: LiveTideState = EMPTY_LIVE_TIDE;
    Given('an empty live tide state', () => {
      state = EMPTY_LIVE_TIDE;
    });
    When('a snapshot with 14 readings over 65 minutes arrives', () => {
      state = applyLiveMessage(state, snapshotMessage(14));
    });
    Then('the state keeps the readings from the last hour', () => {
      expect(state.readings).toHaveLength(13);
      expect(state.readings[0]?.time).toBe('2026-10-20T15:15:00Z');
      expect(state.gauge).toBe('Skerries Harbour');
    });
    And('the trend is "rising"', () => {
      expect(state.trend).toBe('rising');
    });
  });

  Scenario('A new reading is appended once', ({ Given, When, Then }) => {
    let state: LiveTideState = EMPTY_LIVE_TIDE;
    Given('a live tide state from a snapshot', () => {
      state = applyLiveMessage(EMPTY_LIVE_TIDE, snapshotMessage(3));
    });
    When('the same new reading arrives twice', () => {
      const message: SseMessage = {
        event: 'reading',
        data: '{"time":"2026-10-20T15:25:00Z","levelM":0.26,"trend":"rising"}',
      };
      state = applyLiveMessage(applyLiveMessage(state, message), message);
    });
    Then('it is appended once', () => {
      expect(state.readings.map((reading) => reading.levelM)).toEqual([0.2, 0.22, 0.24, 0.26]);
    });
  });

  Scenario('A malformed event is ignored', ({ Given, When, Then }) => {
    let before: LiveTideState = EMPTY_LIVE_TIDE;
    let after: LiveTideState = EMPTY_LIVE_TIDE;
    Given('a live tide state from a snapshot', () => {
      before = applyLiveMessage(EMPTY_LIVE_TIDE, snapshotMessage(3));
    });
    When('a reading arrives without a level', () => {
      after = applyLiveMessage(before, {
        event: 'reading',
        data: '{"time":"2026-10-20T15:25:00Z"}',
      });
    });
    Then('the state is unchanged', () => {
      expect(after).toBe(before);
    });
  });

  Scenario('Levels print signed, like a tide table', ({ Then }) => {
    Then('0.439 prints as "+0.44 m" and -0.12 prints as "−0.12 m"', () => {
      expect(formatLevel(0.439)).toBe('+0.44 m');
      expect(formatLevel(-0.12)).toBe('−0.12 m');
    });
  });

  Scenario('The status line says how long ago the stream last spoke', ({ Then }) => {
    Then(
      '2 seconds prints as "just now", 18 seconds as "18s ago" and 150 seconds as "2 min ago"',
      () => {
        expect(formatSince(2_000)).toBe('just now');
        expect(formatSince(18_000)).toBe('18s ago');
        expect(formatSince(150_000)).toBe('2 min ago');
      }
    );
  });
  Scenario("Switching spot never shows the last spot's gauge", ({ Given, When, Then, And }) => {
    let held: SpotLiveTide = { spotId: 'donabate', tide: EMPTY_LIVE_TIDE };
    Given('live readings held for Donabate', () => {
      held = applySpotLiveMessage(held, { spotId: 'donabate', message: snapshotMessage(6) });
      expect(liveTideFor(held, 'donabate').readings.length).toBeGreaterThan(0);
    });
    When('the spot changes to Lahinch before its gauge has spoken', () => undefined);
    Then('the card shows no readings for Lahinch', () => {
      expect(liveTideFor(held, 'lahinch')).toEqual(EMPTY_LIVE_TIDE);
    });
    And("Lahinch's first snapshot replaces nothing from Donabate", () => {
      held = applySpotLiveMessage(held, { spotId: 'lahinch', message: snapshotMessage(2) });
      expect(held.spotId).toBe('lahinch');
      expect(liveTideFor(held, 'lahinch').readings).toHaveLength(2);
    });
  });

  Scenario(
    "Changing spot does not carry the last gauge's live status",
    ({ Given, When, Then, And }) => {
      const held: SpotConnection = { spotId: 'donabate', status: 'live', lastActivityAt: START };
      Given('a live connection held for Donabate', () => {
        expect(connectionFor(held, 'donabate')).toEqual({
          spotId: 'donabate',
          status: 'live',
          lastActivityAt: START,
        });
      });
      When('the spot changes to Lahinch before its stream has reported', () => undefined);
      Then('the card shows Lahinch as connecting', () => {
        expect(connectionFor(held, 'lahinch').status).toBe('connecting');
      });
      And('it shows no activity time from Donabate', () => {
        expect(connectionFor(held, 'lahinch').lastActivityAt).toBeUndefined();
      });
    }
  );
});
