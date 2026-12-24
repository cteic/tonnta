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
import { loadSpotOutlook, outlookOptionsFor, TIDE_WAIT_MS } from './conditions';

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

/** The worker's copy differs from Open-Meteo's, so a test can tell which one was used. */
const WORKER_HOURS = HOURS.map((hour) => ({ ...hour, waveHeightM: 0.9 }));
const WORKER_READ_AT = NOW - 12 * 60_000;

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
    vi.unstubAllGlobals();
  });

  Scenario('The native app does not wait for the EPA', ({ Given, When, Then }) => {
    let outlook: SpotOutlook | undefined;
    Given('the forecast and tides answer at once but the EPA never answers', () => {
      answerAtOnce();
      vi.mocked(fetchWaterQualityAlert).mockReturnValue(new Promise(() => undefined));
    });
    When('the outlook loads on a phone', async () => {
      outlook = await loadSpotOutlook('donabate', outlookOptionsFor('android'));
    });
    Then('the forecast is ready', () => {
      expect(outlook?.forecastHours).toHaveLength(24);
    });
  });

  Scenario('Slow tide predictions do not hold the forecast', ({ Given, When, Then, And }) => {
    let outlook: SpotOutlook | undefined;
    let tideSignal: AbortSignal | null | undefined;
    Given('the forecast answers at once but the tide predictions never answer', () => {
      answerAtOnce();
      vi.stubGlobal('fetch', (_input: RequestInfo | URL, init?: RequestInit) => {
        tideSignal = init?.signal;
        return new Promise<Response>(() => undefined);
      });
      vi.mocked(fetchTideEvents).mockImplementation(async (_station, _days, fetchImpl = fetch) => {
        await fetchImpl('https://tides.test');
        return [];
      });
    });
    When('the outlook loads and 10 seconds pass', async () => {
      const loading = loadSpotOutlook('donabate', outlookOptionsFor('android'));
      await vi.advanceTimersByTimeAsync(TIDE_WAIT_MS);
      outlook = await loading;
    });
    Then('the forecast is ready with no tides', () => {
      expect(outlook?.forecastHours).toHaveLength(24);
      expect(outlook?.tides).toEqual([]);
    });
    And('the tide request is cancelled', () => {
      expect(tideSignal?.aborted).toBe(true);
    });
  });

  Scenario('The website still checks bathing water', ({ Given, When, Then }) => {
    let outlook: SpotOutlook | undefined;
    Given('the EPA has a bathing restriction at Donabate', () => {
      answerAtOnce();
      vi.mocked(fetchWaterQualityAlert).mockResolvedValue({
        beachId: 'IEEABWC020_0000_0100',
        beachName: 'Donabate, Balcarrick Beach',
        restrictionInPlace: true,
      });
    });
    When('the outlook loads on the website', async () => {
      outlook = await loadSpotOutlook('donabate', outlookOptionsFor('web'));
    });
    Then('the outlook shows the restriction', () => {
      expect(outlook?.waterQualityStatus).toBe('restricted');
    });
  });

  Scenario("The worker's forecast is used when it answers", ({ Given, When, Then, And }) => {
    let outlook: SpotOutlook | undefined;
    Given('the worker has the forecast', () => {
      answerAtOnce();
      vi.mocked(fetchForecastFromWorker).mockResolvedValue({
        hours: WORKER_HOURS,
        readAt: WORKER_READ_AT,
      });
    });
    When('the outlook loads', async () => {
      outlook = await loadSpotOutlook('donabate', { waterQuality: false });
    });
    Then('the forecast comes from the worker', () => {
      expect(outlook?.forecastHours).toEqual(WORKER_HOURS);
    });
    And('the forecast is dated when the worker read it, not when the phone asked', () => {
      expect(outlook?.forecastReadAt).toBe(WORKER_READ_AT);
      expect(outlook?.loadedAt).toBe(NOW);
    });
  });

  Scenario('The worker fails, so the app asks Open-Meteo itself', ({ Given, When, Then, And }) => {
    let outlook: SpotOutlook | undefined;
    Given('the worker answers with an error', answerAtOnce);
    When('the outlook loads', async () => {
      outlook = await loadSpotOutlook('donabate', { waterQuality: false });
    });
    Then('the forecast comes from Open-Meteo', () => {
      expect(outlook?.forecastHours).toEqual(HOURS);
    });
    And('the forecast is dated now', () => {
      expect(outlook?.forecastReadAt).toBe(NOW);
    });
  });
});
