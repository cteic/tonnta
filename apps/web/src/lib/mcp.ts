import {
  DEFAULT_SPOT_ID,
  getSpot,
  isDaylight,
  isRecord,
  MAX_FORECAST_AGE_MS,
  MAX_WATER_QUALITY_AGE_MS,
  SPOTS,
  sunTimes,
  waterQualityMessage,
} from '@tonnta/data';
import type { Spot, TideEvent } from '@tonnta/types';
import type { SpotConditions } from '@tonnta/web-conditions';
import {
  compassPoint,
  conditionsAt,
  formatDayName,
  formatHour,
  WIND_STATE_LABEL,
} from '@tonnta/web-conditions';

import { SITE_NAME, SITE_URL } from '@/lib/site';

/**
 * A minimal MCP server over JSON-RPC 2.0, hand-rolled — the surface is
 * `initialize`, `tools/list` and `tools/call`, which is small enough that a
 * framework would be more code than the thing it wraps.
 *
 * One tool, deliberately: `get_surf_conditions` returns the current
 * conditions at a spot, in prose first and numbers second. It reports facts
 * only (schema version 3): no verdict, reason, board call or good window.
 * The surfer decides. It takes a spot id, so every spot in the registry is
 * reachable.
 */

export const MCP_PROTOCOL_VERSION = '2026-07-28';
export const SURF_TOOL_NAME = 'get_surf_conditions';
export const MCP_SCHEMA_VERSION = 3;

/** The vertical datum of the Marine Institute tide heights: OD Malin, not local mean sea level. */
export const TIDE_HEIGHT_DATUM = 'OD Malin';

/** Advertised in the tool schema so an agent need not guess a spot id. */
const SPOT_IDS: readonly string[] = SPOTS.map((spot) => spot.id);

export const JSON_RPC_INVALID_REQUEST = -32600;
export const JSON_RPC_METHOD_NOT_FOUND = -32601;
export const JSON_RPC_INVALID_PARAMS = -32602;

type JsonRpcId = string | number | null;

interface JsonRpcRequest {
  method: string;
  id: JsonRpcId;
  params: unknown;
  /** A notification carries no id and gets no response body. */
  isNotification: boolean;
}

export interface JsonRpcSuccess {
  jsonrpc: '2.0';
  id: JsonRpcId;
  result: Record<string, unknown>;
}

export interface JsonRpcFailure {
  jsonrpc: '2.0';
  id: JsonRpcId;
  error: { code: number; message: string };
}

export type JsonRpcResponse = JsonRpcSuccess | JsonRpcFailure;

interface JsonSchemaProperty {
  type: string;
  description: string;
  default?: string;
}

interface JsonSchemaObject {
  type: 'object';
  properties: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties: false;
}

export interface McpTool {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchemaObject;
}

export const SURF_TOOL: McpTool = {
  name: SURF_TOOL_NAME,
  title: 'Get surf conditions',
  description:
    'Current surf conditions for a Tonnta spot, defaulting to Donabate beach, County Dublin, Ireland: wave height, period and direction, wind speed, gusts and direction, whether the wind is offshore, cross-shore or onshore, sea temperature, the next tide (heights relative to OD Malin), the latest buoy reading and EPA bathing-notice status. Facts only: it gives no verdict, advice or board call, and reports unknown when a source fails.',
  inputSchema: {
    type: 'object',
    properties: {
      spot_id: {
        type: 'string',
        description: `Spot identifier. One of: ${SPOT_IDS.join(', ')}.`,
        default: DEFAULT_SPOT_ID,
      },
    },
    additionalProperties: false,
  },
};

export const MCP_TOOLS: readonly McpTool[] = [SURF_TOOL];

function success(id: JsonRpcId, result: Record<string, unknown>): JsonRpcSuccess {
  return { jsonrpc: '2.0', id, result };
}

function failure(id: JsonRpcId, code: number, message: string): JsonRpcFailure {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

function readId(value: unknown): JsonRpcId {
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  return null;
}

/** JSON-RPC 2.0 envelope check — anything malformed is an invalid request. */
export function parseJsonRpcRequest(body: unknown): JsonRpcRequest | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  if (body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return undefined;
  }
  return {
    method: body.method,
    id: readId(body.id),
    params: body.params,
    isNotification: body.id === undefined,
  };
}

interface SurfToolArgs {
  spotId: string;
}

/** Runtime-validated arguments — the wire is untrusted, so no casts. */
export function parseSurfToolArgs(value: unknown): SurfToolArgs | undefined {
  if (value === undefined || value === null) {
    return { spotId: DEFAULT_SPOT_ID };
  }
  if (!isRecord(value)) {
    return undefined;
  }
  const raw = value.spot_id;
  if (raw === undefined) {
    return { spotId: DEFAULT_SPOT_ID };
  }
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return undefined;
  }
  return { spotId: raw.trim() };
}

function nextTide(tides: TideEvent[], now: Date): TideEvent | undefined {
  const iso = now.toISOString();
  return tides.find((tide) => tide.time >= iso);
}

/** Spoken country name per registry country code. */
const COUNTRY_NAME: Record<Spot['country'], string> = {
  IE: 'Ireland',
  ES: 'Spain',
};

/** The page a reader should open for a spot: `/` serves the default one. */
function spotUrl(spot: Spot): string {
  return spot.id === DEFAULT_SPOT_ID ? `${SITE_URL}/` : `${SITE_URL}/s/${spot.id}`;
}

/**
 * The prose half of the tool result. Agents quote sentences far more
 * reliably than they quote JSON, so this is what leads the response.
 */
export function buildConditionsSummary(conditions: SpotConditions, now: Date): string {
  conditions = conditionsAt(conditions, now.getTime());
  const { spot, currentHour } = conditions;
  const daylight = isDaylight(now.getTime(), spot.latitude, spot.longitude);
  const lines: string[] = [
    `${spot.name}, ${spot.region}, ${COUNTRY_NAME[spot.country]}: current conditions. Facts only, not advice.`,
    daylight ? 'It is daylight.' : 'It is dark.',
    'Forecast values describe modeled weather, not water quality.',
  ];

  if (currentHour === undefined) {
    lines.push('Current forecast: unknown. The forecast source is unavailable or out of date.');
  } else {
    const wind = `${Math.round(currentHour.windSpeedKmh)} km/h ${WIND_STATE_LABEL[currentHour.windState]} from ${compassPoint(currentHour.windDirectionDeg)}, gusts ${Math.round(currentHour.windGustKmh)} km/h`;
    const sea =
      currentHour.seaTempC !== undefined ? `, sea ${currentHour.seaTempC.toFixed(1)}°C` : '';
    lines.push(
      `Waves ${currentHour.waveHeightM.toFixed(1)}m at ${currentHour.wavePeriodS.toFixed(0)}s from ${compassPoint(currentHour.waveDirectionDeg)}, wind ${wind}${sea}.`
    );
  }

  const tide = nextTide(conditions.tides, now);
  if (tide !== undefined) {
    lines.push(
      `Tide is ${tide.kind === 'high' ? 'coming in' : 'going out'}. Next ${tide.kind} water ${formatDayName(tide.time, spot.timezone)} ${formatHour(tide.time, spot.timezone)} at ${tide.heightM.toFixed(1)}m relative to ${TIDE_HEIGHT_DATUM}.`
    );
  }

  lines.push(
    `Water-quality notices: ${waterQualityMessage(conditions.waterQualityStatus ?? 'unchecked')}`
  );

  if (conditions.warnings.length > 0) {
    lines.push(conditions.warnings.join(' '));
  }

  lines.push(`Full picture: ${spotUrl(spot)}`);
  return lines.join('\n');
}

/** The numbers, for anything that would rather compute than read. */
export function buildConditionsPayload(
  conditions: SpotConditions,
  now: Date
): Record<string, unknown> {
  conditions = conditionsAt(conditions, now.getTime());
  const { spot, currentHour } = conditions;
  const daylight = isDaylight(now.getTime(), spot.latitude, spot.longitude);
  const tide = nextTide(conditions.tides, now);

  let validUntil = now.getTime();
  if (currentHour !== undefined) {
    validUntil = Math.min(
      Date.parse(currentHour.time) + 3_600_000,
      conditions.loadedAt + MAX_FORECAST_AGE_MS
    );
    // The daylight fact flips at sunrise and sunset.
    const { sunrise, sunset } = sunTimes(now.getTime(), spot.latitude, spot.longitude);
    for (const boundary of [sunrise, sunset]) {
      if (boundary !== undefined && boundary > now.getTime()) {
        validUntil = Math.min(validUntil, boundary);
      }
    }
  }

  if (
    conditions.waterQualityStatus === 'not-reported' &&
    conditions.waterQualityCheck?.status === 'checked'
  ) {
    validUntil = Math.min(
      validUntil,
      conditions.waterQualityCheck.checkedAt + MAX_WATER_QUALITY_AGE_MS
    );
  }
  const payload: Record<string, unknown> = {
    schemaVersion: MCP_SCHEMA_VERSION,
    evaluatedAt: now.toISOString(),
    validUntil: new Date(validUntil).toISOString(),
    spot: {
      id: spot.id,
      name: spot.name,
      region: spot.region,
      country: spot.country,
      latitude: spot.latitude,
      longitude: spot.longitude,
      timezone: spot.timezone,
    },
    forecastStatus: currentHour === undefined ? 'unknown' : 'current',
    daylight,
    waterQualityStatus: conditions.waterQualityStatus ?? 'unchecked',
    waterQualityMeasured: false,
    waterQualityNoticeScope:
      spot.epaBeachId === undefined ? 'unmapped' : 'in-season-incidents-only',
    waterQualityNotice: waterQualityMessage(conditions.waterQualityStatus ?? 'unchecked'),
    warnings: conditions.warnings,
    source: spotUrl(spot),
  };

  if (currentHour !== undefined) {
    payload.forecastHour = {
      time: currentHour.time,
      waveHeightM: currentHour.waveHeightM,
      wavePeriodS: currentHour.wavePeriodS,
      waveDirectionDeg: currentHour.waveDirectionDeg,
      windSpeedKmh: currentHour.windSpeedKmh,
      windGustKmh: currentHour.windGustKmh,
      windDirectionDeg: currentHour.windDirectionDeg,
      windDirection: compassPoint(currentHour.windDirectionDeg),
      windState: currentHour.windState,
      ...(currentHour.seaTempC !== undefined ? { seaTempC: currentHour.seaTempC } : {}),
    };
  }
  if (tide !== undefined) {
    payload.tide = {
      state: tide.kind === 'high' ? 'rising' : 'falling',
      heightDatum: TIDE_HEIGHT_DATUM,
      nextEvent: { kind: tide.kind, time: tide.time, heightM: tide.heightM },
    };
  }
  if (conditions.buoy !== undefined) {
    payload.buoy = conditions.buoy;
  }
  return payload;
}

export interface McpDependencies {
  loadConditions: (spotId: string) => Promise<SpotConditions>;
  now: () => Date;
}

function toolError(id: JsonRpcId, message: string): JsonRpcSuccess {
  return success(id, {
    content: [{ type: 'text', text: message }],
    isError: true,
  });
}

async function callTool(
  id: JsonRpcId,
  params: unknown,
  deps: McpDependencies
): Promise<JsonRpcResponse> {
  if (!isRecord(params) || typeof params.name !== 'string') {
    return failure(id, JSON_RPC_INVALID_PARAMS, 'A tool name is required.');
  }
  if (params.name !== SURF_TOOL_NAME) {
    return failure(id, JSON_RPC_INVALID_PARAMS, `Unknown tool: ${params.name}`);
  }

  const args = parseSurfToolArgs(params.arguments);
  if (args === undefined) {
    return failure(id, JSON_RPC_INVALID_PARAMS, 'spot_id must be a non-empty string.');
  }
  if (getSpot(args.spotId) === undefined) {
    return toolError(id, `No such spot: ${args.spotId}. Known spots: ${SPOT_IDS.join(', ')}.`);
  }

  try {
    const conditions = await deps.loadConditions(args.spotId);
    const now = deps.now();
    return success(id, {
      content: [{ type: 'text', text: buildConditionsSummary(conditions, now) }],
      structuredContent: buildConditionsPayload(conditions, now),
      isError: false,
    });
  } catch {
    return toolError(id, 'The sea data is unavailable right now — try again in a few minutes.');
  }
}

/** Returns undefined for notifications, which get an empty 202 back. */
export async function handleMcpRequest(
  body: unknown,
  deps: McpDependencies
): Promise<JsonRpcResponse | undefined> {
  const request = parseJsonRpcRequest(body);
  if (request === undefined) {
    return failure(null, JSON_RPC_INVALID_REQUEST, 'Expected a JSON-RPC 2.0 request object.');
  }
  if (request.isNotification) {
    return undefined;
  }

  switch (request.method) {
    case 'initialize':
      return success(request.id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SITE_NAME.toLowerCase(), title: SITE_NAME, version: '1.0.0' },
        instructions:
          'Call get_surf_conditions for the current surf conditions as facts: waves, wind, sea temperature, tide and buoy readings. It gives no verdict or advice; the surfer decides. It defaults to Donabate beach, County Dublin; pass spot_id for another spot.',
      });
    case 'tools/list':
      return success(request.id, { tools: MCP_TOOLS });
    case 'tools/call':
      return callTool(request.id, request.params, deps);
    case 'ping':
      return success(request.id, {});
    default:
      return failure(request.id, JSON_RPC_METHOD_NOT_FOUND, `Unknown method: ${request.method}`);
  }
}
