/**
 * When an upstream answer left its source: its Date header, less its Age when
 * a shared cache held it. The fetch cache keeps the headers with the body, so
 * a cached answer keeps the time it was first read.
 */
export function responseReadAt(response: Response): number | undefined {
  const sentAt = Date.parse(response.headers.get('date') ?? '');
  if (!Number.isFinite(sentAt)) return undefined;
  const ageS = Number(response.headers.get('age') ?? '0');
  return Number.isFinite(ageS) && ageS > 0 ? sentAt - ageS * 1000 : sentAt;
}

export interface ReadTimeRecorder {
  fetch: typeof fetch;
  /**
   * The oldest read time among the answers that were used, never later than
   * `nowMs`. Undefined when nothing was read or one answer carried no time:
   * an unknown read time is never replaced with the clock.
   */
  readAt: (nowMs: number) => number | undefined;
}

/** Wrap a fetch so the read time of every successful answer is kept. */
export function recordReadTimes(fetchImpl: typeof fetch): ReadTimeRecorder {
  const times: (number | undefined)[] = [];
  return {
    fetch: async (input, init) => {
      const response = await fetchImpl(input, init);
      if (response.ok) times.push(responseReadAt(response));
      return response;
    },
    readAt: (nowMs) => {
      let oldest = nowMs;
      for (const time of times) {
        if (time === undefined) return undefined;
        oldest = Math.min(oldest, time);
      }
      return times.length === 0 ? undefined : oldest;
    },
  };
}
