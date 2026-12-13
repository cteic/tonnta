import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { describe, expect, it } from 'vitest';

import { FACTS_ONLY_REASON, getSpot, isRecord, sunTimes } from '@tonnta/data';
import type { HourlyConditions, Spot, VerdictResult } from '@tonnta/types';
import type { SpotConditions } from '@tonnta/web-conditions';

import type { JsonRpcResponse } from './mcp';
import {
  buildConditionsPayload,
  buildConditionsSummary,
  handleMcpRequest,
  MCP_PROTOCOL_VERSION,
  SURF_TOOL,
  SURF_TOOL_NAME,
} from './mcp';
import { SITE_URL } from './site';

const feature = await loadFeature('./mcp.feature');

const NOW = new Date('2026-08-18T09:00:00.000Z');

function spotNamed(id: string): Spot {
  const spot = getSpot(id);
  if (spot === undefined) {
    throw new Error(`the spot registry no longer has ${id}`);
  }
  return spot;
}

const CURRENT_HOUR: HourlyConditions = {
  time: '2026-08-18T09:00:00.000Z',
  waveHeightM: 0.6,
  wavePeriodS: 5,
  waveDirectionDeg: 70,
  windSpeedKmh: 12,
  windGustKmh: 18,
  windDirectionDeg: 250,
  windState: 'cross-off',
  seaTempC: 15.2,
};

const NOW_VERDICT: VerdictResult = {
  verdict: 'go',
  board: 'longboard',
  reason: '0.6m at 5s and the wind is clean — worth going down.',
};

function conditionsFixture(): SpotConditions {
  return {
    spot: spotNamed('donabate'),
    loadedAt: NOW.getTime(),
    forecastStatus: 'current',
    board: 'longboard',
    headline: { kind: 'verdict', hour: CURRENT_HOUR, result: NOW_VERDICT },
    currentHour: CURRENT_HOUR,
    days: [],
    dayFacts: [],
    hours: [CURRENT_HOUR],
    tides: [{ time: '2026-08-18T14:20:00.000Z', kind: 'high', heightM: 3.9 }],
    swimNow: { verdict: 'ok', reason: 'Choppy but swimmable.', nearHighTide: true },
    swimWindows: [],
    warnings: [],
  };
}

/** Schema version 2 advice fields. None may appear in a v3 result. */
const ADVICE_FIELDS = [
  'verdict',
  'verdictLabel',
  'reason',
  'swimVerdict',
  'swimReason',
  'swimRecommendationWithheld',
  'board',
  'nextGoodWindow',
] as const;

const VERDICT_WORDS =
  /\b(GO|MAYBE|FLAT|BLOWN OUT|FACTS ONLY|worth going|Board call|bring the|Next good window|Stay out of the water)\b/;

function expectFactsOnly(payload: Record<string, unknown>, summary: string): void {
  expect(payload.schemaVersion).toBe(3);
  for (const field of ADVICE_FIELDS) expect(payload).not.toHaveProperty(field);
  expect(summary).not.toMatch(VERDICT_WORDS);
  expect(summary).not.toMatch(/Longboard|Foamie|\bSUP\b/);
}

function dependencies(conditions: SpotConditions = conditionsFixture()) {
  return {
    loadConditions: (): Promise<SpotConditions> => Promise.resolve(conditions),
    now: (): Date => NOW,
  };
}

function firstText(content: unknown): string {
  if (!Array.isArray(content)) {
    return '';
  }
  const first: unknown = content[0];
  if (!isRecord(first) || typeof first.text !== 'string') {
    return '';
  }
  return first.text;
}

function resultOf(response: JsonRpcResponse | undefined): Record<string, unknown> {
  if (response === undefined || !('result' in response)) {
    throw new Error('expected a JSON-RPC result');
  }
  return response.result;
}

function errorOf(response: JsonRpcResponse | undefined): { code: number; message: string } {
  if (response === undefined || !('error' in response)) {
    throw new Error('expected a JSON-RPC error');
  }
  return response.error;
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('A client negotiates capabilities', ({ Given, When, Then }) => {
    let body: unknown;
    let response: JsonRpcResponse | undefined;

    Given('a JSON-RPC initialize request', () => {
      body = { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} };
    });
    When('the endpoint handles it', async () => {
      response = await handleMcpRequest(body, dependencies());
    });
    Then('it answers with the protocol version and the server name', () => {
      const result = resultOf(response);
      expect(result.protocolVersion).toBe(MCP_PROTOCOL_VERSION);
      expect(result.serverInfo).toMatchObject({ name: 'tonnta' });
    });
  });

  Scenario('A client lists the tools', ({ Given, When, Then }) => {
    let body: unknown;
    let response: JsonRpcResponse | undefined;

    Given('a JSON-RPC tools/list request', () => {
      body = { jsonrpc: '2.0', id: 2, method: 'tools/list' };
    });
    When('the endpoint handles it', async () => {
      response = await handleMcpRequest(body, dependencies());
    });
    Then('it returns get_surf_conditions with an input schema', () => {
      const tools = resultOf(response).tools;
      expect(Array.isArray(tools)).toBe(true);
      expect(tools).toHaveLength(1);
      expect(tools).toMatchObject([
        {
          name: SURF_TOOL_NAME,
          inputSchema: { type: 'object', additionalProperties: false },
        },
      ]);
    });
  });

  Scenario('An agent asks for the conditions at Donabate', ({ Given, When, Then, And }) => {
    let body: unknown;
    let response: JsonRpcResponse | undefined;

    Given('conditions of 0.6m at 5s with a cross-off breeze', () => {
      body = {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: SURF_TOOL_NAME, arguments: { spot_id: 'donabate' } },
      };
    });
    When('the agent calls get_surf_conditions', async () => {
      response = await handleMcpRequest(body, dependencies());
    });
    Then(
      'the result leads with a readable summary of the facts, with no verdict or board call',
      () => {
        const result = resultOf(response);
        expect(result.isError).toBe(false);
        const content = result.content;
        expect(content).toMatchObject([{ type: 'text' }]);
        const text = firstText(content);
        expect(text).toContain('Donabate');
        expect(text).toContain('Facts only, not advice');
        expect(text).toContain('0.6m at 5s');
        expect(text).toContain('gusts 18 km/h');
        expect(text).toContain('Next high water');
        expect(text).toContain('relative to OD Malin');
        expect(text).not.toMatch(VERDICT_WORDS);
        expect(text).not.toContain('Longboard');
      }
    );
    And('the result also carries the numbers as structured content with schema version 3', () => {
      const structured = resultOf(response).structuredContent;
      if (!isRecord(structured)) throw new Error('expected structured content');
      expectFactsOnly(structured, firstText(resultOf(response).content));
      expect(structured).toMatchObject({
        schemaVersion: 3,
        forecastStatus: 'current',
        daylight: true,
        forecastHour: {
          waveHeightM: 0.6,
          wavePeriodS: 5,
          windSpeedKmh: 12,
          windState: 'cross-off',
          windDirection: 'WSW',
          seaTempC: 15.2,
        },
        tide: { state: 'rising', heightDatum: 'OD Malin' },
        spot: { id: 'donabate', latitude: 53.487, longitude: -6.107 },
      });
    });
  });

  Scenario('A spot outside Ireland is named with its own country', ({ Given, When, Then, And }) => {
    let body: unknown;
    let response: JsonRpcResponse | undefined;

    Given('conditions at El Cotillo, Fuerteventura', () => {
      body = {
        jsonrpc: '2.0',
        id: 8,
        method: 'tools/call',
        params: { name: SURF_TOOL_NAME, arguments: { spot_id: 'el-cotillo' } },
      };
    });
    When('the agent calls get_surf_conditions for that spot', async () => {
      const conditions = conditionsFixture();
      conditions.spot = spotNamed('el-cotillo');
      response = await handleMcpRequest(body, dependencies(conditions));
    });
    Then('the summary places it in Spain, not Ireland', () => {
      const text = firstText(resultOf(response).content);
      expect(text).toContain('El Cotillo, Fuerteventura, Spain');
      expect(text).not.toContain('Ireland');
      expect(resultOf(response).structuredContent).toMatchObject({
        spot: { id: 'el-cotillo', country: 'ES' },
      });
    });
    And("it links to that spot's own page rather than the home page", () => {
      const text = firstText(resultOf(response).content);
      expect(text).toContain('/s/el-cotillo');
      expect(resultOf(response).structuredContent).toMatchObject({
        source: `${SITE_URL}/s/el-cotillo`,
      });
    });
  });

  Scenario('An agent asks about a spot that shows facts only', ({ Given, When, Then }) => {
    let body: unknown;
    let response: JsonRpcResponse | undefined;

    Given('conditions at Mullaghmore Head, which has no rating', () => {
      body = {
        jsonrpc: '2.0',
        id: 9,
        method: 'tools/call',
        params: { name: SURF_TOOL_NAME, arguments: { spot_id: 'mullaghmore-head' } },
      };
    });
    When('the agent calls get_surf_conditions for that spot', async () => {
      const unrated: VerdictResult = { verdict: 'unrated', reason: FACTS_ONLY_REASON };
      const conditions = conditionsFixture();
      conditions.spot = spotNamed('mullaghmore-head');
      delete conditions.board;
      conditions.headline = { kind: 'verdict', hour: CURRENT_HOUR, result: unrated };
      response = await handleMcpRequest(body, dependencies(conditions));
    });
    Then('the summary carries the same facts and never a verdict word', () => {
      const text = firstText(resultOf(response).content);
      expect(text).toContain('Mullaghmore Head');
      expect(text).toContain('0.6m at 5s');
      const structured = resultOf(response).structuredContent;
      if (!isRecord(structured)) throw new Error('expected structured content');
      expectFactsOnly(structured, text);
      expect(structured.forecastStatus).toBe('current');
    });
  });

  Scenario('An unknown method is a JSON-RPC error', ({ Given, When, Then }) => {
    let body: unknown;
    let response: JsonRpcResponse | undefined;

    Given('a JSON-RPC request for a method that does not exist', () => {
      body = { jsonrpc: '2.0', id: 4, method: 'resources/list' };
    });
    When('the endpoint handles it', async () => {
      response = await handleMcpRequest(body, dependencies());
    });
    Then('it returns error -32601 and no result', () => {
      expect(errorOf(response).code).toBe(-32601);
      expect(errorOf(response).message).toContain('resources/list');
      expect(response === undefined ? true : 'result' in response).toBe(false);
    });
  });

  Scenario('A malformed envelope is rejected', ({ Given, When, Then }) => {
    let body: unknown;
    let response: JsonRpcResponse | undefined;

    Given('a body that is not a JSON-RPC request', () => {
      body = { hello: 'there' };
    });
    When('the endpoint handles it', async () => {
      response = await handleMcpRequest(body, dependencies());
    });
    Then('it returns error -32600', () => {
      expect(errorOf(response).code).toBe(-32600);
    });
  });

  Scenario('A bad spot argument is rejected', ({ Given, When, Then }) => {
    let body: unknown;
    let response: JsonRpcResponse | undefined;

    Given('a tools/call request with an empty spot_id', () => {
      body = {
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: SURF_TOOL_NAME, arguments: { spot_id: '  ' } },
      };
    });
    When('the endpoint handles it', async () => {
      response = await handleMcpRequest(body, dependencies());
    });
    Then('it returns error -32602', () => {
      expect(errorOf(response).code).toBe(-32602);
    });
  });

  Scenario('A notification gets no response body', ({ Given, When, Then }) => {
    let body: unknown;
    let response: JsonRpcResponse | undefined;

    Given('a JSON-RPC notification with no id', () => {
      body = { jsonrpc: '2.0', method: 'notifications/initialized' };
    });
    When('the endpoint handles it', async () => {
      response = await handleMcpRequest(body, dependencies());
    });
    Then('nothing is returned', () => {
      expect(response).toBeUndefined();
    });
  });
});

describe('live MCP daylight and freshness', () => {
  function at(clock: number): SpotConditions {
    const conditions = conditionsFixture();
    const hour = {
      ...CURRENT_HOUR,
      time: new Date(Math.floor(clock / 3_600_000) * 3_600_000).toISOString(),
    };
    return { ...conditions, loadedAt: clock - 1000, hours: [hour], currentHour: hour };
  }

  it('reports daylight as a fact on both sides of sunrise and sunset, with no advice', () => {
    const spot = spotNamed('donabate');
    const { sunrise, sunset } = sunTimes(NOW.getTime(), spot.latitude, spot.longitude);
    if (sunrise === undefined || sunset === undefined) throw new Error('missing sun times');
    for (const [clock, dark] of [
      [sunrise - 1, true],
      [Math.ceil(sunrise), false],
      [sunrise + 1, false],
      [sunset - 1, false],
      [Math.floor(sunset), false],
      [sunset + 1, true],
    ] as const) {
      const conditions = at(clock);
      const payload = buildConditionsPayload(conditions, new Date(clock));
      const summary = buildConditionsSummary(conditions, new Date(clock));
      expectFactsOnly(payload, summary);
      expect(payload.daylight).toBe(!dark);
      expect(payload.forecastStatus).toBe('current');
      expect(payload.forecastHour).toBeDefined();
      expect(summary).toContain(dark ? 'It is dark.' : 'It is daylight.');
    }
  });

  it('reports unknown instead of a default reading for stale and missing coverage', () => {
    for (const conditions of [
      { ...conditionsFixture(), loadedAt: NOW.getTime() - 3_600_000 },
      { ...conditionsFixture(), hours: [] },
      { ...conditionsFixture(), hours: [{ ...CURRENT_HOUR, time: '2026-08-18T10:00:00Z' }] },
      { ...conditionsFixture(), hours: [{ ...CURRENT_HOUR, time: '2026-08-18T08:00:00Z' }] },
    ]) {
      const payload = buildConditionsPayload(conditions, NOW);
      const summary = buildConditionsSummary(conditions, NOW);
      expectFactsOnly(payload, summary);
      expect(payload.forecastStatus).toBe('unknown');
      expect(payload.forecastHour).toBeUndefined();
      expect(JSON.stringify(payload)).not.toContain('flat');
      expect(summary).toContain('Current forecast: unknown');
      expect(summary).not.toContain('0.6m');
    }
  });

  it('reads the clock after loading so a sunset crossed during fetch is dark', async () => {
    const spot = spotNamed('donabate');
    const { sunset } = sunTimes(NOW.getTime(), spot.latitude, spot.longitude);
    if (sunset === undefined) throw new Error('missing sunset');
    let clock = sunset - 1;
    const response = await handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 44,
        method: 'tools/call',
        params: { name: SURF_TOOL_NAME },
      },
      {
        now: () => new Date(clock),
        loadConditions: async () => {
          clock = sunset + 1;
          return at(clock);
        },
      }
    );
    expect(resultOf(response).structuredContent).toMatchObject({
      schemaVersion: 3,
      daylight: false,
    });
  });
  it('bounds live validity by hour end, freshness and sunset', () => {
    const spot = spotNamed('donabate');
    const { sunset } = sunTimes(NOW.getTime(), spot.latitude, spot.longitude);
    if (sunset === undefined) throw new Error('missing sunset');
    const clock = Math.floor(sunset) - 60_000;
    const nearingSunset = buildConditionsPayload(at(clock), new Date(clock));
    expect(nearingSunset.validUntil).toBe(new Date(sunset).toISOString());
    expect(buildConditionsPayload(conditionsFixture(), NOW).validUntil).toBe(
      '2026-08-18T10:00:00.000Z'
    );
    expect(
      buildConditionsPayload({ ...conditionsFixture(), loadedAt: NOW.getTime() - 3_599_000 }, NOW)
        .validUntil
    ).toBe('2026-08-18T09:00:01.000Z');
    expect(buildConditionsPayload({ ...conditionsFixture(), hours: [] }, NOW).validUntil).toBe(
      NOW.toISOString()
    );
  });
});

describe('MCP schema version 3 has no advice', () => {
  it('never reports a good window, even when a later hour would have been GO', () => {
    const conditions = conditionsFixture();
    conditions.hours = [
      { ...CURRENT_HOUR, waveHeightM: 0.1 },
      { ...CURRENT_HOUR, time: '2026-08-18T10:00:00.000Z' },
    ];
    const payload = buildConditionsPayload(conditions, NOW);
    const summary = buildConditionsSummary(conditions, NOW);
    expectFactsOnly(payload, summary);
    expect(summary).not.toContain('11:00');
  });

  it('reports short-period sea as its numbers, not as uncertainty advice', () => {
    const conditions = conditionsFixture();
    conditions.hours = [{ ...CURRENT_HOUR, wavePeriodS: 3 }];
    const payload = buildConditionsPayload(conditions, NOW);
    const summary = buildConditionsSummary(conditions, NOW);
    expectFactsOnly(payload, summary);
    expect(payload.forecastHour).toMatchObject({ wavePeriodS: 3 });
    expect(summary).toContain('0.6m at 3s');
  });

  it('describes the tool and the server as facts only', async () => {
    expect(SURF_TOOL.description).toContain('Facts only');
    expect(SURF_TOOL.description).not.toMatch(/verdict \(|board call \(|worth surfing/i);
    const init = resultOf(
      await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' }, dependencies())
    );
    expect(init.instructions).toContain('no verdict or advice');
  });
});

describe('MCP bathing-notice knowledge', () => {
  it('does not expose a positive swim verdict for failed or absent notice knowledge', () => {
    for (const check of [
      { status: 'unavailable' as const, attemptedAt: NOW.getTime() },
      { status: 'unmapped' as const },
      undefined,
    ]) {
      const conditions = conditionsFixture();
      if (check !== undefined) conditions.waterQualityCheck = check;
      const result = buildConditionsPayload(conditions, NOW);
      expectFactsOnly(result, buildConditionsSummary(conditions, NOW));
      expect(result.waterQualityStatus).toBe(check?.status ?? 'unchecked');
      expect(result.waterQualityMeasured).toBe(false);
      expect(result.waterQualityNotice).toContain('Check local advice');
    }
  });
  it('bounds notice reporting by expiry without ever turning empty alerts into swim clearance', () => {
    const conditions = conditionsFixture();
    conditions.waterQualityCheck = { status: 'checked', checkedAt: NOW.getTime() };
    const result = buildConditionsPayload(conditions, NOW);
    expect(result).not.toHaveProperty('swimVerdict');
    expect(result.waterQualityMeasured).toBe(false);
    expect(result.waterQualityNoticeScope).toBe('in-season-incidents-only');
    expect(result.waterQualityStatus).toBe('not-reported');
    expect(result.validUntil).toBe(new Date(NOW.getTime() + 900_000).toISOString());
    expect(result.waterQualityNotice).toContain('Current water quality is unknown');
    const stale = buildConditionsPayload(conditions, new Date(NOW.getTime() + 900_000));
    expect(stale.waterQualityStatus).toBe('stale');
    expect(stale.waterQualityNotice).toContain('need rechecking');
    expect(stale).not.toHaveProperty('swimVerdict');
  });
  it('retains a known restriction despite failed check metadata', () => {
    const conditions = conditionsFixture();
    conditions.waterQualityCheck = { status: 'unavailable', attemptedAt: NOW.getTime() };
    conditions.waterQuality = {
      beachId: 'donabate',
      beachName: 'Donabate',
      restrictionInPlace: true,
    };
    const result = buildConditionsPayload(conditions, NOW);
    expect(result.waterQualityStatus).toBe('restricted');
    expect(result.waterQualityNotice).toContain('bathing restriction');
    expect(result).not.toHaveProperty('swimVerdict');
    expect(buildConditionsSummary(conditions, NOW)).toContain('bathing restriction');
  });
});

describe('MCP prose bathing-notice separation', () => {
  it.each(['stale', 'unchecked', 'restricted'] as const)(
    'includes current %s advice in primary text',
    (status) => {
      const conditions = conditionsFixture();
      if (status === 'stale')
        conditions.waterQualityCheck = { status: 'checked', checkedAt: NOW.getTime() - 900_000 };
      if (status === 'restricted')
        conditions.waterQuality = {
          beachId: 'donabate',
          beachName: 'Donabate',
          restrictionInPlace: true,
        };
      const text = buildConditionsSummary(conditions, NOW);
      expect(text).toContain('modeled weather, not water quality');
      expect(text).toContain('Water-quality notices:');
      if (status === 'restricted') expect(text).toContain('Stay out');
      else {
        expect(text).toContain(status === 'stale' ? 'need rechecking' : 'have not been checked');
      }
    }
  );
});

it('expires notice retrieval metadata even with a large sea', () => {
  const conditions = conditionsFixture();
  conditions.hours = [{ ...CURRENT_HOUR, waveHeightM: 3 }];
  conditions.waterQualityCheck = { status: 'checked', checkedAt: NOW.getTime() };
  const result = buildConditionsPayload(conditions, NOW);
  expect(result).not.toHaveProperty('swimVerdict');
  expect(result.waterQualityStatus).toBe('not-reported');
  expect(result.validUntil).toBe(new Date(NOW.getTime() + 900_000).toISOString());
});

describe('llms.txt matches the implemented MCP contract', () => {
  it('advertises schema version 3 facts and no verdict, board call or swim verdict', async () => {
    const { readFileSync } = await import('node:fs');
    const guide = readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8');
    const agents = guide.slice(guide.indexOf('## For agents'), guide.indexOf('## Optional'));
    expect(agents).toContain(SURF_TOOL_NAME);
    expect(agents).toContain('`schemaVersion: 3`');
    expect(agents).toContain('OD Malin');
    expect(agents).not.toMatch(/mean sea level\)|relative to mean sea level/);
    const payload = buildConditionsPayload(conditionsFixture(), NOW);
    for (const field of Object.keys(payload)) expect(agents).toContain(`\`${field}`);
    expect(agents).not.toMatch(
      /returns the current verdict|board call for|swimVerdict|nextGoodWindow/
    );
  });
});
