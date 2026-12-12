import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import type { BuoyObservation, TideEvent, TideGaugeReading } from '@tonnta/types';

import iwbM2 from './__fixtures__/erddap-iwb-m2.json';
import { ERDDAP_NO_ROWS_404 } from './__fixtures__/erddap-no-rows-404';
import tideGaugeSkerriesHarbour from './__fixtures__/erddap-tide-gauge-skerries-harbour.json';
import tidePredictionSkerries from './__fixtures__/erddap-tide-prediction-skerries.json';
import { fetchBuoyObservation, fetchTideEvents, fetchTideGaugeReadings } from './erddap';

const feature = await loadFeature('./erddap.feature');

type Cell = string | number | null;

interface ErddapFixture {
  table: {
    columnNames: string[];
    columnTypes: string[];
    columnUnits: (string | null)[];
    rows: Cell[][];
  };
}

const BUOY: ErddapFixture = iwbM2;
const TIDES: ErddapFixture = tidePredictionSkerries;
const GAUGE: ErddapFixture = tideGaugeSkerriesHarbour;

const DATASET_BUOY = 'IWBNetwork.json';
const DATASET_TIDES = 'IMI_TidePrediction_HighLow.json';

interface Reply {
  body: string;
  status: number;
}

let requested: string[] = [];

function urlOf(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

/** Stubs global fetch so each dataset gets its own reply. */
function stubErddap(replyFor: (url: string) => Reply): void {
  requested = [];
  const fakeFetch: typeof fetch = async (input) => {
    const url = urlOf(input);
    requested.push(url);
    const { body, status } = replyFor(url);
    return new Response(body, { status });
  };
  vi.stubGlobal('fetch', fakeFetch);
}

function byDataset(buoy: ErddapFixture, tides: ErddapFixture, gauge: ErddapFixture) {
  return (url: string): Reply => {
    let fixture = gauge;
    if (url.includes(DATASET_BUOY)) fixture = buoy;
    if (url.includes(DATASET_TIDES)) fixture = tides;
    return { body: JSON.stringify(fixture), status: 200 };
  };
}

function withRows(fixture: ErddapFixture, rows: Cell[][]): ErddapFixture {
  return { table: { ...fixture.table, rows } };
}

function withoutColumn(fixture: ErddapFixture, name: string): ErddapFixture {
  const index = fixture.table.columnNames.indexOf(name);
  const drop = <T>(values: T[]): T[] => values.filter((_, i) => i !== index);
  return {
    table: {
      columnNames: drop(fixture.table.columnNames),
      columnTypes: drop(fixture.table.columnTypes),
      columnUnits: drop(fixture.table.columnUnits),
      rows: fixture.table.rows.map(drop),
    },
  };
}

/** Sets the named cells of the newest (last) row. */
function withLastRowCells(fixture: ErddapFixture, cells: Record<string, Cell>): ErddapFixture {
  const rows = fixture.table.rows.map((row, rowIndex) =>
    rowIndex === fixture.table.rows.length - 1
      ? row.map((cell, i) => {
          const name = fixture.table.columnNames[i];
          return name !== undefined && name in cells ? (cells[name] ?? null) : cell;
        })
      : row
  );
  return withRows(fixture, rows);
}

function unitOf(fixture: ErddapFixture, column: string): string | null | undefined {
  return fixture.table.columnUnits[fixture.table.columnNames.indexOf(column)];
}

/** The buoy observation parsed from `fixture`, using a fetch of its own. */
async function fetchBuoyObservationWith(
  fixture: ErddapFixture
): Promise<BuoyObservation | undefined> {
  const own: typeof fetch = async () => new Response(JSON.stringify(fixture), { status: 200 });
  return fetchBuoyObservation('M2', own);
}

describeFeature(feature, ({ AfterEachScenario, Scenario }) => {
  AfterEachScenario(() => {
    vi.unstubAllGlobals();
  });

  Scenario(
    'The latest buoy reading comes from a saved M2 response',
    ({ Given, When, Then, And }) => {
      let observation: BuoyObservation | undefined;

      Given('ERDDAP returns the saved IWBNetwork response for M2', () => {
        stubErddap(byDataset(BUOY, TIDES, GAUGE));
      });
      When('the buoy observation is fetched for M2', async () => {
        observation = await fetchBuoyObservation('M2');
      });
      Then('it asks IWBNetwork for station M2 over the last two days', () => {
        expect(requested).toEqual([
          'https://erddap.marine.ie/erddap/tabledap/IWBNetwork.json?' +
            'time,station_id,WaveHeight,WavePeriod,WindSpeed,WindDirection,SeaTemperature' +
            '&station_id=%22M2%22&time%3E=now-2days',
        ]);
      });
      And('it returns the 13:00 UTC reading from M2', () => {
        expect(observation).toMatchObject({
          stationId: 'M2',
          time: '2026-12-08T13:00:00Z',
          waveHeightM: 0.703,
          wavePeriodS: 3.516,
          windDirectionDeg: 227,
          seaTempC: 13.149,
          source: 'marine-institute',
        });
        expect(unitOf(BUOY, 'WaveHeight')).toBe('meters');
        expect(unitOf(BUOY, 'SeaTemperature')).toBe('degrees_C');
      });
      And('the wind speed is converted from knots to km/h', () => {
        expect(unitOf(BUOY, 'WindSpeed')).toBe('knots');
        expect(observation?.windSpeedKmh).toBeCloseTo(14.117 * 1.852, 6);
      });
    }
  );

  Scenario(
    'Tide predictions can reach back for turns that have passed',
    ({ Given, When, Then }) => {
      Given('ERDDAP returns the saved tide prediction response for Skerries', () => {
        stubErddap(byDataset(BUOY, TIDES, GAUGE));
      });
      When(
        'the tide events are fetched for Skerries over 2 days and the last 24 hours',
        async () => {
          await fetchTideEvents('Skerries', 2, fetch, 24);
        }
      );
      Then('it asks IMI_TidePrediction_HighLow for station Skerries from 24 hours ago', () => {
        expect(requested).toEqual([
          'https://erddap.marine.ie/erddap/tabledap/IMI_TidePrediction_HighLow.json?' +
            'time,stationID,tide_time_category,Water_Level_ODMalin' +
            '&stationID=%22Skerries%22&time%3E=now-24hours&time%3C=now%2B2days',
        ]);
      });
    }
  );

  Scenario('Tide predictions come from a saved Skerries response', ({ Given, When, Then, And }) => {
    let events: TideEvent[] = [];

    Given('ERDDAP returns the saved tide prediction response for Skerries', () => {
      stubErddap(byDataset(BUOY, TIDES, GAUGE));
    });
    When('the tide events are fetched for Skerries over 3 days', async () => {
      events = await fetchTideEvents('Skerries', 3);
    });
    Then('it asks IMI_TidePrediction_HighLow for station Skerries over the next 3 days', () => {
      expect(requested).toEqual([
        'https://erddap.marine.ie/erddap/tabledap/IMI_TidePrediction_HighLow.json?' +
          'time,stationID,tide_time_category,Water_Level_ODMalin' +
          '&stationID=%22Skerries%22&time%3E=now&time%3C=now%2B3days',
      ]);
    });
    And('it returns two lows and two highs in time order with heights in metres', () => {
      expect(unitOf(TIDES, 'Water_Level_ODMalin')).toBe('metres');
      expect(events).toEqual([
        { time: '2026-12-08T16:50:00Z', kind: 'low', heightM: -1.625 },
        { time: '2026-12-08T23:15:00Z', kind: 'high', heightM: 1.648 },
        { time: '2026-12-09T05:00:00Z', kind: 'low', heightM: -1.627 },
        { time: '2026-12-09T11:25:00Z', kind: 'high', heightM: 1.849 },
      ]);
    });
  });

  Scenario(
    'Tide gauge readings come from a saved Skerries Harbour response',
    ({ Given, When, Then, And }) => {
      let readings: TideGaugeReading[] = [];

      Given('ERDDAP returns the saved tide gauge response for Skerries Harbour', () => {
        stubErddap(byDataset(BUOY, TIDES, GAUGE));
      });
      When('the tide gauge readings are fetched for Skerries Harbour over 60 minutes', async () => {
        readings = await fetchTideGaugeReadings('Skerries Harbour', 60);
      });
      Then(
        'it asks IrishNationalTideGaugeNetwork for Skerries Harbour over the last 60 minutes',
        () => {
          expect(requested).toEqual([
            'https://erddap.marine.ie/erddap/tabledap/IrishNationalTideGaugeNetwork.json?' +
              'time,station_id,Water_Level_OD_Malin' +
              '&station_id=%22Skerries%20Harbour%22&time%3E=now-60minutes',
          ]);
        }
      );
      And('it returns four readings five minutes apart, oldest first', () => {
        expect(unitOf(GAUGE, 'Water_Level_OD_Malin')).toBe('metres');
        expect(readings).toEqual([
          { time: '2026-12-08T13:05:00Z', levelM: 0.669 },
          { time: '2026-12-08T13:10:00Z', levelM: 0.589 },
          { time: '2026-12-08T13:15:00Z', levelM: 0.521 },
          { time: '2026-12-08T13:20:00Z', levelM: 0.447 },
        ]);
      });
    }
  );

  Scenario('An empty rows array yields no data', ({ Given, Then, And }) => {
    Given('ERDDAP returns a table with no rows', () => {
      stubErddap(byDataset(withRows(BUOY, []), withRows(TIDES, []), withRows(GAUGE, [])));
    });
    Then('the buoy observation is undefined', async () => {
      await expect(fetchBuoyObservation('M2')).resolves.toBeUndefined();
    });
    And('the tide events are an empty list', async () => {
      await expect(fetchTideEvents('Skerries')).resolves.toEqual([]);
    });
    And('the tide gauge readings are an empty list', async () => {
      await expect(fetchTideGaugeReadings('Skerries Harbour')).resolves.toEqual([]);
    });
  });

  Scenario('An empty window answered with 404 is no data, not an error', ({ Given, Then, And }) => {
    Given('ERDDAP answers with its saved "no matching results" 404', () => {
      stubErddap(() => ({ body: ERDDAP_NO_ROWS_404, status: 404 }));
    });
    Then('the buoy observation is undefined', async () => {
      await expect(fetchBuoyObservation('M2')).resolves.toBeUndefined();
    });
    And('the tide events are an empty list', async () => {
      await expect(fetchTideEvents('Skerries')).resolves.toEqual([]);
    });
    And('the tide gauge readings are an empty list', async () => {
      await expect(fetchTideGaugeReadings('Skerries Harbour')).resolves.toEqual([]);
    });
  });

  Scenario('Any other 404 still throws', ({ Given, Then, And }) => {
    Given('ERDDAP answers 404 because the dataset is not found', () => {
      stubErddap(() => ({
        body: 'Error {\n    code=404;\n    message="Not Found: Resource not found.";\n}\n',
        status: 404,
      }));
    });
    Then('fetching the buoy observation throws "ERDDAP IWBNetwork: HTTP 404"', async () => {
      await expect(fetchBuoyObservation('M2')).rejects.toThrow('ERDDAP IWBNetwork: HTTP 404');
    });
    And('fetching the tide events throws "ERDDAP tides: HTTP 404"', async () => {
      await expect(fetchTideEvents('Skerries')).rejects.toThrow('ERDDAP tides: HTTP 404');
    });
    And('fetching the tide gauge readings throws "ERDDAP tide gauge: HTTP 404"', async () => {
      await expect(fetchTideGaugeReadings('Skerries Harbour')).rejects.toThrow(
        'ERDDAP tide gauge: HTTP 404'
      );
    });
  });

  Scenario('A missing buoy measurement column drops only that field', ({ Given, Then, And }) => {
    let observation: BuoyObservation | undefined;
    Given('ERDDAP returns the saved M2 response without the WaveHeight column', () => {
      stubErddap(byDataset(withoutColumn(BUOY, 'WaveHeight'), TIDES, GAUGE));
    });
    Then('the buoy observation has no wave height', async () => {
      observation = await fetchBuoyObservation('M2');
      expect(observation).toBeDefined();
      expect(observation?.waveHeightM).toBeUndefined();
    });
    And(
      'it keeps the 13:00 UTC time, the wave period, the wind and the sea temperature',
      async () => {
        const full = await fetchBuoyObservationWith(BUOY);
        expect(observation).toEqual({ ...full, waveHeightM: undefined });
        expect(observation?.time).toContain('T13:00:00');
        expect(observation?.wavePeriodS).toBeDefined();
        expect(observation?.windSpeedKmh).toBeDefined();
        expect(observation?.seaTempC).toBeDefined();
      }
    );
  });

  Scenario('A missing required column throws', ({ Given, Then, And }) => {
    Given('ERDDAP returns the saved responses with a required column removed', () => {
      stubErddap(
        byDataset(
          withoutColumn(BUOY, 'time'),
          withoutColumn(TIDES, 'tide_time_category'),
          withoutColumn(GAUGE, 'Water_Level_OD_Malin')
        )
      );
    });
    Then('fetching the buoy observation throws "ERDDAP: missing column time"', async () => {
      await expect(fetchBuoyObservation('M2')).rejects.toThrow('ERDDAP: missing column time');
    });
    And('fetching the tide events throws "ERDDAP: missing column tide_time_category"', async () => {
      await expect(fetchTideEvents('Skerries')).rejects.toThrow(
        'ERDDAP: missing column tide_time_category'
      );
    });
    And(
      'fetching the tide gauge readings throws "ERDDAP: missing column Water_Level_OD_Malin"',
      async () => {
        await expect(fetchTideGaugeReadings('Skerries Harbour')).rejects.toThrow(
          'ERDDAP: missing column Water_Level_OD_Malin'
        );
      }
    );
  });

  Scenario('A server error throws', ({ Given, Then, And }) => {
    Given('ERDDAP answers with HTTP 500', () => {
      stubErddap(() => ({ body: 'Internal Server Error', status: 500 }));
    });
    Then('fetching the buoy observation throws "ERDDAP IWBNetwork: HTTP 500"', async () => {
      await expect(fetchBuoyObservation('M2')).rejects.toThrow('ERDDAP IWBNetwork: HTTP 500');
    });
    And('fetching the tide events throws "ERDDAP tides: HTTP 500"', async () => {
      await expect(fetchTideEvents('Skerries')).rejects.toThrow('ERDDAP tides: HTTP 500');
    });
    And('fetching the tide gauge readings throws "ERDDAP tide gauge: HTTP 500"', async () => {
      await expect(fetchTideGaugeReadings('Skerries Harbour')).rejects.toThrow(
        'ERDDAP tide gauge: HTTP 500'
      );
    });
  });

  Scenario('Malformed JSON throws', ({ Given, Then }) => {
    Given('ERDDAP answers 200 with a truncated JSON body', () => {
      stubErddap((url) => ({
        body: byDataset(BUOY, TIDES, GAUGE)(url).body.slice(0, 80),
        status: 200,
      }));
    });
    Then('every ERDDAP fetch throws a JSON syntax error', async () => {
      await expect(fetchBuoyObservation('M2')).rejects.toThrow(SyntaxError);
      await expect(fetchTideEvents('Skerries')).rejects.toThrow(SyntaxError);
      await expect(fetchTideGaugeReadings('Skerries Harbour')).rejects.toThrow(SyntaxError);
    });
  });

  Scenario('Null and NaN cells drop only what they affect', ({ Given, Then, And }) => {
    Given('the saved responses with null and NaN cells in the newest rows', () => {
      stubErddap(
        byDataset(
          withLastRowCells(BUOY, { WaveHeight: null, SeaTemperature: 'NaN' }),
          withLastRowCells(TIDES, { Water_Level_ODMalin: null }),
          withLastRowCells(GAUGE, { Water_Level_OD_Malin: 'NaN' })
        )
      );
    });
    Then(
      'the buoy observation keeps its time and drops the missing wave height and sea temperature',
      async () => {
        const observation = await fetchBuoyObservation('M2');
        expect(observation?.time).toBe('2026-12-08T13:00:00Z');
        expect(observation?.wavePeriodS).toBe(3.516);
        expect(observation).not.toHaveProperty('waveHeightM');
        expect(observation).not.toHaveProperty('seaTempC');
      }
    );
    And('the tide event with no height is skipped', async () => {
      const events = await fetchTideEvents('Skerries');
      expect(events.map((event) => event.time)).toEqual([
        '2026-12-08T16:50:00Z',
        '2026-12-08T23:15:00Z',
        '2026-12-09T05:00:00Z',
      ]);
    });
    And('the tide gauge reading with no level is skipped', async () => {
      const readings = await fetchTideGaugeReadings('Skerries Harbour');
      expect(readings.map((reading) => reading.time)).toEqual([
        '2026-12-08T13:05:00Z',
        '2026-12-08T13:10:00Z',
        '2026-12-08T13:15:00Z',
      ]);
    });
  });
});
