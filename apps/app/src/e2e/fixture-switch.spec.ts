import { afterEach, describe, expect, it, vi } from 'vitest';

const MARINE =
  'https://marine-api.open-meteo.com/v1/marine?latitude=53.487&longitude=-6.107&forecast_days=7';

describe('the fixture switch', () => {
  const original = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = original;
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function loadWith(flag: string | undefined) {
    const network = vi.fn<typeof fetch>(() => Promise.resolve(new Response('network')));
    globalThis.fetch = network;
    vi.stubEnv('EXPO_PUBLIC_E2E', flag);
    vi.resetModules();
    await import('./fixture-switch');
    return network;
  }

  it('leaves the network fetch in place when EXPO_PUBLIC_E2E is unset', async () => {
    const network = await loadWith(undefined);

    const response = await fetch(MARINE);

    expect(await response.text()).toBe('network');
    expect(network).toHaveBeenCalledOnce();
  });

  it('leaves the network fetch in place for any value other than 1', async () => {
    const network = await loadWith('true');

    await fetch(MARINE);

    expect(network).toHaveBeenCalledOnce();
  });

  it('answers forecast requests from fixtures when EXPO_PUBLIC_E2E is 1', async () => {
    const network = await loadWith('1');
    await vi.waitFor(
      () => {
        expect(globalThis.fetch).not.toBe(network);
      },
      { timeout: 10_000 }
    );

    const response = await fetch(MARINE);
    const body: unknown = await response.json();

    expect(body).toHaveProperty('hourly.time');
    expect(network).not.toHaveBeenCalled();
  }, 15_000);
});
