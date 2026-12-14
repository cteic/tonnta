import { describe, expect, it, vi } from 'vitest';

import type { ConditionsTimeline, HourConditions } from './conditions-timeline';
import {
  currentEntry,
  fetchConditionsTimeline,
  isConditionsTimeline,
  toAndroidSnapshot,
  toTimelineEntries,
} from './conditions-timeline';
import type { WidgetSink } from './widget-refresh';
import { refreshWidgetContent } from './widget-refresh';

const START = Date.parse('2026-12-21T14:00:00Z');
const HOUR = 3_600_000;
const hour = (time = new Date(START).toISOString()): HourConditions => ({
  time,
  daylight: true,
  validUntil: new Date(Date.parse(time) + HOUR).toISOString(),
  waveHeightM: 0.6,
  wavePeriodS: 5,
  waveDirectionDeg: 80,
  windSpeedKmh: 12,
  windGustKmh: 16,
  windDirectionDeg: 250,
  windState: 'offshore',
});
const timeline = (hours: HourConditions[] = [hour()]): ConditionsTimeline => ({
  schemaVersion: 3,
  spot: { id: 'donabate', name: 'Donabate' },
  generatedAt: new Date(START).toISOString(),
  hours,
});
const sink = (): WidgetSink => ({
  updateTimeline: vi.fn<WidgetSink['updateTimeline']>(),
  updateSnapshot: vi.fn<WidgetSink['updateSnapshot']>(),
});
const fetchSource =
  (source: ConditionsTimeline): typeof fetch =>
  async () =>
    Response.json(source);

describe('Widget source expiry and compatibility', () => {
  it('schedules an unavailable entry after the last daylight forecast, without a network callback', () => {
    const entries = toTimelineEntries(timeline(), START);
    expect(currentEntry(entries, START + HOUR - 1)?.props.waves).toBe('0.6m @ 5s');
    expect(currentEntry(entries, START + HOUR)?.props.status).toBe('unavailable');
    expect(currentEntry(entries, START + 24 * HOUR)?.props.wind).toBe('');
  });

  it('expires the source after an hour, not at the end of a seven-day forecast', () => {
    const entries = toTimelineEntries(
      timeline([hour(), hour(new Date(START + HOUR).toISOString())]),
      START
    );
    expect(entries.at(-1)?.date.getTime()).toBe(START + HOUR);
    expect(currentEntry(entries, START + HOUR)?.props.status).toBe('unavailable');
  });

  it('clears the gap before future data and does not substitute a future entry as current', () => {
    const future = timeline([hour(new Date(START + HOUR / 2).toISOString())]);
    const entries = toTimelineEntries(future, START);
    expect(currentEntry(entries, START)?.props.status).toBe('unavailable');
    expect(currentEntry(entries, START - 1)).toBeUndefined();
  });

  it('rejects any validity boundary other than the hour end', () => {
    expect(isConditionsTimeline(timeline())).toBe(true);
    for (const validUntil of [START + HOUR / 2, START + 2 * HOUR]) {
      const source = timeline([{ ...hour(), validUntil: new Date(validUntil).toISOString() }]);
      expect(isConditionsTimeline(source)).toBe(false);
    }
  });

  it('shows night hours as facts under a dark label and rejects other schema versions', () => {
    const time = '2026-12-21T17:00:00Z';
    const dark = { ...timeline([{ ...hour(time), daylight: false }]), generatedAt: time };
    expect(isConditionsTimeline(dark)).toBe(true);
    const props = toTimelineEntries(dark)[0]?.props;
    expect(props?.status).toBe('dark');
    expect(props?.eyebrow).toBe('Dorcha · Dark');
    expect(props?.waves).toBe('0.6m @ 5s');
    for (const schemaVersion of [undefined, 1, 2, 4]) {
      expect(isConditionsTimeline({ ...timeline(), schemaVersion })).toBe(false);
    }
  });

  it.each([
    { ...hour(), waveHeightM: NaN },
    { ...hour(), windGustKmh: -1 },
    { ...hour(), windDirectionDeg: 361 },
    { ...hour(), windState: 'howling' },
    { ...hour(), time: 'bad date' },
    { ...hour(), validUntil: new Date(START).toISOString() },
  ])('rejects malformed timestamps or non-finite values', (bad) => {
    expect(isConditionsTimeline({ ...timeline(), hours: [bad] })).toBe(false);
  });

  it.each(['verdict', 'board', 'reason'])('rejects an hour carrying a %s field', (field) => {
    expect(isConditionsTimeline({ ...timeline(), hours: [{ ...hour(), [field]: 'go' }] })).toBe(
      false
    );
  });

  it('trusts its own daylight check over a server that claims daylight at night', () => {
    const time = '2026-12-21T17:00:00Z';
    const source = { ...timeline([{ ...hour(time), daylight: true }]), generatedAt: time };
    expect(toTimelineEntries(source)[0]?.props.status).toBe('dark');
  });

  it('rejects stale/future-generated sources and unknown spot locations', () => {
    expect(toTimelineEntries(timeline(), START + HOUR)[0]?.props.status).toBe('unavailable');
    expect(toTimelineEntries(timeline(), START - 1)[0]?.props.status).toBe('unavailable');
    expect(
      toTimelineEntries({ ...timeline(), spot: { id: 'unknown', name: 'Unknown' } }, START)[0]
        ?.props.status
    ).toBe('unavailable');
    expect(toTimelineEntries(timeline(), NaN)).toEqual([]);
  });

  it('rejects a spot Irish name that is not text, and keeps a missing one optional', () => {
    const withName = (irishName: unknown): unknown => ({
      ...timeline(),
      spot: { id: 'donabate', name: 'Donabate', irishName },
    });
    expect(isConditionsTimeline(withName(123))).toBe(false);
    expect(isConditionsTimeline(withName('Domhnach Bat'))).toBe(true);
    expect(isConditionsTimeline(timeline())).toBe(true);
  });

  it('uses a timestamped Android snapshot of waves and wind only', () => {
    const props = toAndroidSnapshot(timeline(), START + 10_000);
    expect(props.waves).toBe('0.6m @ 5s');
    expect(props.wind).toBe('12km/h WSW offshore · gusts 16km/h');
    expect(props.note).toContain('Forecast for the hour below');
    expect(props).not.toHaveProperty('verdict');
    expect(props).not.toHaveProperty('board');
    expect(props.footer).toContain('Mon 14:00–15:00');
  });

  it('bounds time spent reading the response body as well as waiting for headers', async () => {
    const fetchImpl: typeof fetch = async () => {
      const response = Response.json({});
      response.json = () => new Promise<unknown>(() => {});
      return response;
    };
    await expect(
      fetchConditionsTimeline('https://worker.test/conditions', fetchImpl, 10)
    ).rejects.toThrow('no response within 10ms');
  });
});

describe('Widget refresh writes', () => {
  it('validates a fresh response against completion time, not request-start time', async () => {
    const target = sink();
    let now = START;
    const delayed: typeof fetch = async () => {
      now += 5_000;
      return Response.json({ ...timeline(), generatedAt: new Date(now - 1_000).toISOString() });
    };
    expect(
      await refreshWidgetContent(
        'ios',
        target,
        'https://worker.test/conditions',
        () => now,
        delayed
      )
    ).toBe(true);
    expect(target.updateTimeline).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          date: new Date(now),
          props: expect.objectContaining({ status: 'forecast' }),
        }),
      ])
    );
  });

  it('does not revive an expired response when the fetch crosses its validity limit', async () => {
    const target = sink();
    let now = START + HOUR - 1;
    const delayed: typeof fetch = async () => {
      now += 2;
      return Response.json(timeline());
    };
    expect(
      await refreshWidgetContent(
        'ios',
        target,
        'https://worker.test/conditions',
        () => now,
        delayed
      )
    ).toBe(false);
    expect(target.updateTimeline).toHaveBeenLastCalledWith([
      { date: new Date(now), props: expect.objectContaining({ status: 'unavailable' }) },
    ]);
  });

  it('hands the terminal expiry entry to iOS', async () => {
    const target = sink();
    expect(
      await refreshWidgetContent(
        'ios',
        target,
        'https://worker.test/conditions',
        START,
        fetchSource(timeline())
      )
    ).toBe(true);
    expect(target.updateTimeline).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          date: new Date(START + HOUR),
          props: expect.objectContaining({ status: 'unavailable', wind: '' }),
        }),
      ])
    );
  });

  it('writes an Android snapshot of facts with no verdict or board', async () => {
    const target = sink();
    expect(
      await refreshWidgetContent(
        'android',
        target,
        'https://worker.test/conditions',
        START,
        fetchSource(timeline())
      )
    ).toBe(true);
    expect(target.updateSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'forecast', waves: '0.6m @ 5s' })
    );
    expect(target.updateSnapshot).not.toHaveBeenCalledWith(
      expect.objectContaining({ verdict: expect.anything() })
    );
  });

  it.each(['ios', 'android'])(
    'clears old conditions after a failed %s refresh',
    async (platform) => {
      const target = sink();
      const failing: typeof fetch = async () => {
        throw new Error('offline');
      };
      expect(
        await refreshWidgetContent(
          platform,
          target,
          'https://worker.test/conditions',
          START,
          failing
        )
      ).toBe(false);
      if (platform === 'ios')
        expect(target.updateTimeline).toHaveBeenCalledWith([
          {
            date: new Date(START),
            props: expect.objectContaining({ status: 'unavailable', wind: '' }),
          },
        ]);
      else
        expect(target.updateSnapshot).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'unavailable', wind: '' })
        );
    }
  );

  it.each(['ios', 'android'])('clears expired or missing-current data for %s', async (platform) => {
    const target = sink();
    expect(
      await refreshWidgetContent(
        platform,
        target,
        'https://worker.test/conditions',
        START + HOUR,
        fetchSource(timeline())
      )
    ).toBe(false);
    expect(platform === 'ios' ? target.updateTimeline : target.updateSnapshot).toHaveBeenCalled();
  });

  it('clears previously displayed conditions before a pending network request completes', async () => {
    const target = sink();
    let finish: ((response: Response) => void) | undefined;
    const pending: typeof fetch = () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      });
    const refresh = refreshWidgetContent(
      'ios',
      target,
      'https://worker.test/conditions',
      START,
      pending
    );
    expect(target.updateTimeline).toHaveBeenCalledWith([
      { date: new Date(START), props: expect.objectContaining({ status: 'unavailable' }) },
    ]);
    if (finish === undefined) throw new Error('request did not start');
    finish(Response.json(timeline()));
    await expect(refresh).resolves.toBe(true);
  });

  it('returns failure rather than claiming success if the native write fails', async () => {
    const target = sink();
    target.updateTimeline = () => {
      throw new Error('native unavailable');
    };
    expect(
      await refreshWidgetContent(
        'ios',
        target,
        'https://worker.test/conditions',
        START,
        fetchSource(timeline())
      )
    ).toBe(false);
  });
});
