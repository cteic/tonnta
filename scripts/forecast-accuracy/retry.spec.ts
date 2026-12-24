import { describe, expect, it } from 'vitest';

import { PermanentError, withRetry } from './retry.ts';

function recorder() {
  const waits: number[] = [];
  return {
    waits,
    sleep: (ms: number) => {
      waits.push(ms);
      return Promise.resolve();
    },
  };
}

describe('retry', () => {
  it('returns the first success without waiting', async () => {
    const { waits, sleep } = recorder();
    await expect(withRetry(() => Promise.resolve('ok'), sleep, [10, 20])).resolves.toBe('ok');
    expect(waits).toEqual([]);
  });

  it('tries again after a failure and waits between attempts', async () => {
    const { waits, sleep } = recorder();
    let calls = 0;
    const task = () => {
      calls += 1;
      return calls < 3 ? Promise.reject(new Error('fetch failed')) : Promise.resolve(calls);
    };
    await expect(withRetry(task, sleep, [10, 20])).resolves.toBe(3);
    expect(waits).toEqual([10, 20]);
  });

  it('gives up after the last wait and names the cause', async () => {
    const { waits, sleep } = recorder();
    const task = () =>
      Promise.reject(new Error('fetch failed', { cause: new Error('ECONNRESET') }));
    await expect(withRetry(task, sleep, [10, 20])).rejects.toThrow(
      'fetch failed (ECONNRESET), after 3 attempts'
    );
    expect(waits).toEqual([10, 20]);
  });

  it('does not retry a permanent failure', async () => {
    const { waits, sleep } = recorder();
    let calls = 0;
    const task = () => {
      calls += 1;
      return Promise.reject(new PermanentError('HTTP 404'));
    };
    await expect(withRetry(task, sleep, [10, 20])).rejects.toThrow('HTTP 404');
    expect(calls).toBe(1);
    expect(waits).toEqual([]);
  });
});
