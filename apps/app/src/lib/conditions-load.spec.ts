import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import {
  fetchForecastFromWorker,
  fetchHourlyConditions,
  fetchTideEvents,
  fetchWaterQualityAlert,
} from '@tonnta/data';
import type * as DataModule from '@tonnta/data';
import type { HourlyConditions } from '@tonnta/types';

import type { SpotOutlook } from './conditions';
import { loadSpotOutlook, TIDE_WAIT_MS } from './conditions';

vi.mock('@tonnta/data', async (importOriginal) => ({
  ...(await importOriginal<typeof DataModule>()),
  fetchForecastFromWorker: vi.fn(),
  fetchHourlyConditions: vi.fn(),
  fetchTideEvents: vi.fn(),
  fetchWaterQualityAlert: vi.fn(),
}));

const feature = await loadFeature('./conditions-load.feature');

const NOW = Date.parse('2026-12-09T12:00:00Z');
const HOURS: HourlyConditions[] = Array.from({ length: 24 }, (_, i) => ({
  time: new Date(Date.parse('2026-12-09T00:00:00Z') + i * 3_600_000).toISOString(),
  waveHeightM: 0.6,
  wavePeriodS: 7,
  waveDirectionDeg: 90,
  windSpeedKmh: 10,
  windGustKmh: 15,
  windDirectionDeg: 250,
  windState: 'offshore',
  seaTempC: 10,
}));

function answerAtOnce() {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.mocked(fetchForecastFromWorker).mockReset().mockRejectedValue(new Error('worker down'));
  vi.mocked(fetchHourlyConditions).mockReset().mockResolvedValue(HOURS);
  vi.mocked(fetchTideEvents).mockReset().mockResolvedValue([]);
  vi.mocked(fetchWaterQualityAlert).mockReset().mockResolvedValue(undefined);
}

describeFeature(feature, ({ Scenario, AfterEachScenario }) => {
  AfterEachScenario(() => {
    vi.useRealTimers();
  });

  Scenario(
    'The native app never asks the EPA for bathing-water status',
    ({ Given, When, Then, And }) => {
      let outlook: SpotOutlook | undefined;
      Given('the forecast and tides answer at once', answerAtOnce);
      When('the outlook loads without the water-quality check', async () => {
        outlook = await loadSpotOutlook('donabate', { waterQuality: false });
      });
      Then('the EPA is never asked', () => {
        expect(fetchWaterQualityAlert).not.toHaveBeenCalled();
      });
      And('the forecast is ready', () => {
        expect(outlook?.forecastHours).toHaveLength(24);
      });
    }
  );

  Scenario('Slow tide predictions do not hold the forecast', ({ Given, When, Then }) => {
    let outlook: SpotOutlook | undefined;
    Given('the forecast answers at once but the tide predictions never answer', () => {
      answerAtOnce();
      vi.mocked(fetchTideEvents).mockReturnValue(new Promise(() => undefined));
    });
    When('the outlook loads and 10 seconds pass', async () => {
      const loading = loadSpotOutlook('donabate', { waterQuality: false });
      await vi.advanceTimersByTimeAsync(TIDE_WAIT_MS);
      outlook = await loading;
    });
    Then('the forecast is ready with no tides', () => {
      expect(outlook?.forecastHours).toHaveLength(24);
      expect(outlook?.tides).toEqual([]);
    });
  });

  Scenario('The website still checks bathing water', ({ Given, When, Then }) => {
    Given('the forecast and tides answer at once', answerAtOnce);
    When('the outlook loads with the water-quality check', async () => {
      await loadSpotOutlook('donabate');
    });
    Then("the EPA is asked for Donabate's beach", () => {
      expect(fetchWaterQualityAlert).toHaveBeenCalledWith('IEEABWC020_0000_0100');
    });
  });
  Scenario('The worker answers, so Open-Meteo is not asked', ({ Given, When, Then, And }) => {
    let outlook: SpotOutlook | undefined;
    Given('the worker has the forecast', () => {
      answerAtOnce();
      vi.mocked(fetchForecastFromWorker).mockResolvedValue(HOURS);
    });
    When('the outlook loads', async () => {
      outlook = await loadSpotOutlook('donabate', { waterQuality: false });
    });
    Then('the forecast comes from the worker', () => {
      expect(fetchForecastFromWorker).toHaveBeenCalledTimes(1);
      expect(outlook?.forecastHours).toHaveLength(24);
    });
    And('Open-Meteo is never asked', () => {
      expect(fetchHourlyConditions).not.toHaveBeenCalled();
    });
  });

  Scenario('The worker fails, so the app asks Open-Meteo itself', ({ Given, When, Then }) => {
    let outlook: SpotOutlook | undefined;
    Given('the worker answers with an error', answerAtOnce);
    When('the outlook loads', async () => {
      outlook = await loadSpotOutlook('donabate', { waterQuality: false });
    });
    Then('the forecast comes from Open-Meteo', () => {
      expect(fetchHourlyConditions).toHaveBeenCalledTimes(1);
      expect(outlook?.forecastHours).toHaveLength(24);
    });
  });
});
