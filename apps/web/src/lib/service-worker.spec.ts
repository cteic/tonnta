import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

describe('Service worker navigation fallback', () => {
  it('does not substitute stale surf conditions for an offline swimming route', async () => {
    let response: Promise<Response> | undefined;
    const handlers: Record<string, (event: unknown) => void> = {};
    const match = vi.fn();
    runInNewContext(readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'), {
      self: {
        location: { origin: 'https://tonnta.surf' },
        addEventListener: (name: string, handler: (event: unknown) => void) => {
          handlers[name] = handler;
        },
      },
      URL,
      Response,
      caches: { match },
      fetch: () => Promise.reject(new Error('offline')),
    });
    handlers.fetch?.({
      request: { method: 'GET', url: 'https://tonnta.surf/swim', mode: 'navigate' },
      respondWith: (pending: Promise<Response>) => {
        response = pending;
      },
    });
    const result = await response;
    expect(result?.status).toBe(503);
    expect(await result?.text()).toContain('Live sea conditions are unavailable');
    expect(match).not.toHaveBeenCalled();
  });
});

interface FakeWindow {
  url: string;
  navigate: ReturnType<typeof vi.fn>;
  focus: ReturnType<typeof vi.fn>;
}

function clickNotification(windows: FakeWindow[], url: string | undefined) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const openWindow = vi.fn(async () => null);
  let pending: Promise<unknown> = Promise.resolve();
  runInNewContext(readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'), {
    self: {
      location: { origin: 'https://tonnta.surf' },
      addEventListener: (name: string, handler: (event: unknown) => void) => {
        handlers[name] = handler;
      },
    },
    URL,
    clients: { matchAll: async () => windows, openWindow },
  });
  handlers.notificationclick?.({
    notification: { close: () => undefined, data: { url } },
    waitUntil: (promise: Promise<unknown>) => {
      pending = promise;
    },
  });
  return { openWindow, settled: () => pending };
}

function fakeWindow(): FakeWindow {
  const window: FakeWindow = {
    url: 'https://tonnta.surf/',
    navigate: vi.fn(async () => window),
    focus: vi.fn(async () => window),
  };
  return window;
}

describe('Tapping an alert', () => {
  it('moves an open window to the beach page, then focuses it', async () => {
    const open = fakeWindow();
    const { openWindow, settled } = clickNotification([open], '/s/rossnowlagh');
    await settled();
    expect(open.navigate).toHaveBeenCalledWith('https://tonnta.surf/s/rossnowlagh');
    expect(open.focus).toHaveBeenCalled();
    expect(openWindow).not.toHaveBeenCalled();
  });

  it('opens the beach page when no window is open', async () => {
    const { openWindow, settled } = clickNotification([], '/s/rossnowlagh');
    await settled();
    expect(openWindow).toHaveBeenCalledWith('https://tonnta.surf/s/rossnowlagh');
  });

  it('opens a new window when the open one cannot be moved', async () => {
    const open = fakeWindow();
    open.navigate.mockRejectedValue(new TypeError('not controlled'));
    const { openWindow, settled } = clickNotification([open], '/');
    await settled();
    expect(openWindow).toHaveBeenCalledWith('https://tonnta.surf/');
  });

  it('never opens another site from the payload', async () => {
    const { openWindow, settled } = clickNotification([], 'https://example.com/phish');
    await settled();
    expect(openWindow).toHaveBeenCalledWith('https://tonnta.surf/');
  });
});
