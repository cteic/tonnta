import { describe, expect, it, vi } from 'vitest';

import { fetchTidePredictionSamples } from './erddap';

const COLS = ['time', 'stationID', 'Water_Level_ODM'];
const at = (minute: string) => `2026-12-04T10:${minute}:00Z`;

function fixture(rows: unknown[][], columnNames = COLS) {
  return vi.fn<typeof fetch>().mockResolvedValue(Response.json({ table: { columnNames, rows } }));
}

describe('fetchTidePredictionSamples', () => {
  it('uses the OD Malin predicted series and limits the request to three days', async () => {
    const fetchImpl = fixture([[at('00'), 'Skerries', 0.66]]);
    expect(await fetchTidePredictionSamples('Skerries', 20, fetchImpl)).toEqual([
      { time: '2026-12-04T10:00:00.000Z', levelM: 0.66 },
    ]);
    const url = String(fetchImpl.mock.calls[0]?.[0]);
    expect(url).toContain('/imiTidePrediction.json?time,stationID,Water_Level_ODM');
    expect(url).toContain('stationID=%22Skerries%22&time%3E=now-1hour&time%3C=now%2B3days');
  });

  it('sorts exact samples and retains gaps, negative levels and only the requested station', async () => {
    const fetchImpl = fixture([
      [at('25'), 'Skerries', -0.38],
      [at('00'), 'Skerries', 0.66],
      [at('00'), 'Skerries', 0.66],
      [at('05'), 'Skerries', null],
      [at('10'), 'Sligo', 0.55],
      [at('15'), 'Skerries', 0.49],
      [at('15'), 'Skerries', 0.5],
      ['bad-time', 'Skerries', 0],
    ]);
    expect(await fetchTidePredictionSamples('Skerries', 3, fetchImpl)).toEqual([
      { time: '2026-12-04T10:00:00.000Z', levelM: 0.66 },
      { time: '2026-12-04T10:25:00.000Z', levelM: -0.38 },
    ]);
  });

  it('preserves zero and locates fields by name rather than column order', async () => {
    const fetchImpl = fixture([[0, 'Skerries', at('00')]], [...COLS].reverse());
    expect(await fetchTidePredictionSamples('Skerries', 3, fetchImpl)).toEqual([
      { time: '2026-12-04T10:00:00.000Z', levelM: 0 },
    ]);
  });

  it('handles an empty site without swallowing timeouts or schema changes', async () => {
    const missing = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }));
    const failed = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));
    await expect(fetchTidePredictionSamples('Skerries', 3, missing)).resolves.toEqual([]);
    await expect(fetchTidePredictionSamples('Skerries', 3, failed)).rejects.toThrow('HTTP 503');
    await expect(fetchTidePredictionSamples('Skerries', 3, fixture([], ['time']))).rejects.toThrow(
      'missing column'
    );
  });
});
