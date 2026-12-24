import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('__DEV__', false);
vi.mock('expo-router', () => ({ usePathname: () => '/' }));
vi.mock('posthog-react-native', () => ({
  PostHogErrorBoundary: 'PostHogErrorBoundary',
  PostHogProvider: 'PostHogProvider',
  usePostHog: () => ({ capture: vi.fn(), screen: vi.fn() }),
}));

const { AnalyticsProvider } = await import('./analytics');

describe('What the analytics client is told to leave out', () => {
  const provider = AnalyticsProvider({ children: null });

  it('turns off the location lookup from the IP address, as the privacy policy says', () => {
    expect(provider.props.options.disableGeoip).toBe(true);
  });

  it('records no screen and no taps', () => {
    expect(provider.props.options.enableSessionReplay).toBe(false);
    expect(provider.props.autocapture).toBe(false);
  });
});
