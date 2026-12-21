import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { HourlyConditions, Spot, VerdictResult } from '@tonnta/types';

import { getSpot, SPOTS } from './spots';
import { assessHour, classifyWind, spotThresholds } from './verdict';

const feature = await loadFeature('./spots.feature');

function requireSpot(id: string): Spot {
  const spot = getSpot(id);
  if (spot === undefined) {
    throw new Error(`missing spot ${id}`);
  }
  return spot;
}

function offshoreHour(spot: Spot, waveHeightM: number): HourlyConditions {
  const windDirectionDeg = (spot.facing + 180) % 360;
  return {
    time: '2026-07-09T10:00:00Z',
    waveHeightM,
    wavePeriodS: 6,
    waveDirectionDeg: spot.facing,
    windSpeedKmh: 12,
    windGustKmh: 16,
    windDirectionDeg,
    windState: classifyWind(windDirectionDeg, 12, spot),
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Fuerteventura spots resolve from the registry', ({ Given, When, Then }) => {
    let id = '';
    let spot: Spot | undefined;

    Given('the spot id el-cotillo', () => {
      id = 'el-cotillo';
    });
    When('I look it up in the registry', () => {
      spot = getSpot(id);
    });
    Then('I get El Cotillo in the Atlantic/Canary timezone', () => {
      expect(spot?.name).toBe('El Cotillo');
      expect(spot?.timezone).toBe('Atlantic/Canary');
      expect(spot?.country).toBe('ES');
    });
  });

  Scenario('An unknown spot id resolves to nothing', ({ Given, When, Then }) => {
    let id = '';
    let spot: Spot | undefined;

    Given('the spot id atlantis', () => {
      id = 'atlantis';
    });
    When('I look it up in the registry', () => {
      spot = getSpot(id);
    });
    Then('no spot is found', () => {
      expect(spot).toBeUndefined();
    });
  });

  Scenario('Half a metre is a go at Donabate', ({ Given, When, Then }) => {
    let result: VerdictResult | undefined;

    Given('0.5m waves at 6s with 12km/h offshore wind', () => {
      // hour built per spot in the When step
    });
    When('I assess the hour at Donabate', () => {
      const spot = requireSpot('donabate');
      result = assessHour(offshoreHour(spot, 0.5), spot);
    });
    Then('the verdict should be go', () => {
      expect(result?.verdict).toBe('go');
    });
  });

  Scenario('Half a metre is flat at El Cotillo', ({ Given, When, Then }) => {
    let result: VerdictResult | undefined;

    Given('0.5m waves at 6s with 12km/h offshore wind', () => {
      // hour built per spot in the When step
    });
    When('I assess the hour at El Cotillo', () => {
      const spot = requireSpot('el-cotillo');
      result = assessHour(offshoreHour(spot, 0.5), spot);
    });
    Then('the verdict should be flat', () => {
      expect(result?.verdict).toBe('flat');
    });
  });

  Scenario(
    'Donabate keeps its small-wave threshold with a period guard',
    ({ Given, When, Then, And }) => {
      let spot: Spot | undefined;
      let goFromM = 0;

      Given('the spot id donabate', () => {
        spot = getSpot('donabate');
      });
      When('I resolve its thresholds', () => {
        if (spot === undefined) throw new Error('spot missing');
        goFromM = spotThresholds(spot).goFromM;
      });
      Then('the go-from threshold is 0.4m', () => {
        expect(goFromM).toBe(0.4);
      });
      And('the minimum GO period is 4 seconds', () => {
        if (spot === undefined) throw new Error('spot missing');
        expect(spotThresholds(spot).minGoPeriodS).toBe(4);
      });
    }
  );

  Scenario('A Fuerteventura spot carries its own thresholds', ({ Given, When, Then }) => {
    let spot: Spot | undefined;
    let goFromM = 0;

    Given('the spot id el-cotillo', () => {
      spot = getSpot('el-cotillo');
    });
    When('I resolve its thresholds', () => {
      if (spot === undefined) throw new Error('spot missing');
      goFromM = spotThresholds(spot).goFromM;
    });
    Then('the go-from threshold is 0.8m', () => {
      expect(goFromM).toBe(0.8);
    });
  });
  Scenario(
    'Every Irish spot names a real Marine Institute tide station',
    ({ Given, Then, And }) => {
      // Station IDs from the ERDDAP datasets IMI_TidePrediction_HighLow and
      // IrishNationalTideGaugeNetwork (distinct station IDs, 9 December 2026).
      // An unknown ID makes ERDDAP answer 404, and the spot shows no tides.
      const PREDICTION_STATIONS = new Set([
        'Achill_Island',
        'Aranmore',
        'Arklow',
        'Ballycotton',
        'Ballyglass',
        'Bray_Harbour',
        'Buncranna',
        'Carrigaholt',
        'Castletownbere',
        'Clare_Island',
        'Crosshaven',
        'Dingle',
        'Dublin_Port',
        'Dungarvan',
        'Dunmore',
        'Fenit',
        'Galway',
        'Howth',
        'Inishmore',
        'Killary_Harbour',
        'Killybegs',
        'Kilrush',
        'Kinsale',
        'Lahinch',
        'Letterfrack',
        'Malin_Head',
        'Port_Oriel',
        'Ringaskiddy',
        'Roonagh',
        'Rossaveel',
        'Rosslare',
        'Skerries',
        'Sligo',
        'Tom_Clarke_Bridge',
        'Tory_Island',
        'Union_Hall',
        'Wexford',
        'Wicklow',
      ]);
      const GAUGES = new Set([
        'Aranmore Island - Leabgarrow',
        'Ballycotton Harbour',
        'Ballyglass Harbour',
        'Buncranna',
        'Castletownbere Port',
        'Dingle Harbour',
        'Dublin Port',
        'Dunmore East Harbour',
        'Galway Port',
        'Galway Port 2',
        'Howth Water Level 1',
        'Howth Water Level 2',
        'Inishmore',
        'Killybegs Port',
        'Kilrush Lough',
        'Kinvara - Unreferenced',
        'Malin Head - Portmore Pier',
        'Roonagh Pier',
        'Rosslare',
        'Skerries Harbour',
        'Sligo',
        'Union Hall Harbor',
        'Union Hall Harbor 2',
        'Wexford Harbour',
      ]);
      const irish = SPOTS.filter((spot) => spot.country === 'IE');
      Given(
        'the tide prediction stations and tide gauges the Marine Institute published on 9 December 2026',
        () => undefined
      );
      Then("every spot's tide prediction station is one of them", () => {
        const unknown = irish
          .filter((spot) => spot.tideStationId !== undefined)
          .filter((spot) => !PREDICTION_STATIONS.has(spot.tideStationId ?? ''))
          .map((spot) => `${spot.id}: ${spot.tideStationId ?? ''}`);
        expect(unknown).toEqual([]);
      });
      And("every spot's tide gauge is one of them", () => {
        const unknown = irish
          .filter((spot) => spot.tideGaugeId !== undefined)
          .filter((spot) => !GAUGES.has(spot.tideGaugeId ?? ''))
          .map((spot) => `${spot.id}: ${spot.tideGaugeId ?? ''}`);
        expect(unknown).toEqual([]);
      });
    }
  );

  Scenario('No spot name uses an em dash', ({ Given, Then }) => {
    Given('every spot in the registry', () => {
      expect(SPOTS.length).toBeGreaterThan(0);
    });
    Then('no spot name or Irish name contains an em dash', () => {
      const offenders = SPOTS.filter((spot) =>
        `${spot.name} ${spot.irishName ?? ''}`.includes('\u2014')
      ).map((spot) => spot.id);
      expect(offenders).toEqual([]);
    });
  });

  Scenario('Strandhill and Mullaghmore Head carry Irish names', ({ Given, Then, And }) => {
    Given('the spot registry', () => {
      expect(SPOTS.length).toBeGreaterThan(0);
    });
    Then('Strandhill is "An Leathros" in Irish', () => {
      expect(requireSpot('strandhill').irishName).toBe('An Leathros');
    });
    And('Mullaghmore Head is "Ceann an Mhullaigh Mhóir" in Irish', () => {
      expect(requireSpot('mullaghmore-head').irishName).toBe('Ceann an Mhullaigh Mhóir');
    });
    And('Streedagh has no Irish name', () => {
      expect(requireSpot('streedagh').irishName).toBeUndefined();
    });
  });
});
