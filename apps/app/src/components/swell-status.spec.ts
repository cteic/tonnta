import { describe, expect, it, vi } from 'vitest';

const announce = vi.fn();
vi.mock('react-native', () => ({
  AccessibilityInfo: { announceForAccessibility: announce },
  View: 'View',
}));
vi.mock('./screen', () => ({ Body: 'Body' }));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useEffect: (effect: () => void) => effect(),
}));

const { SwellStatus, SWELL_UNAVAILABLE } = await import('./swell-status');
const { pendingSwellStatus } = await import('@tonnta/feature-map-swell');
const { appSwellSource } = await import('../lib/swell-source');

describe('The swell status on the app map', () => {
  it('keeps a polite live region mounted and announces a failure', () => {
    const failed = SwellStatus({ unavailable: true });
    expect(failed.props.accessibilityLiveRegion).toBe('polite');
    expect(failed.props.children.props.children).toBe(SWELL_UNAVAILABLE);
    expect(announce).toHaveBeenCalledWith(SWELL_UNAVAILABLE);
  });

  it('stays mounted and silent while the layer is fine', () => {
    announce.mockClear();
    const fine = SwellStatus({ unavailable: false });
    expect(fine.props.accessibilityLiveRegion).toBe('polite');
    expect(fine.props.children).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it('shows and announces nothing in a store build, which has no swell source', () => {
    announce.mockClear();
    const source = appSwellSource(false);
    expect(source).toBeUndefined();
    const status = pendingSwellStatus(source !== undefined, false);
    expect(status).toBe('no-source');
    const quiet = SwellStatus({ unavailable: status === 'unavailable' });
    expect(quiet.props.children).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it('shows and announces the error when a configured source fails to load', () => {
    announce.mockClear();
    const source = appSwellSource(true);
    expect(source).toBeDefined();
    const status = pendingSwellStatus(source !== undefined, true);
    expect(status).toBe('unavailable');
    const failed = SwellStatus({ unavailable: status === 'unavailable' });
    expect(failed.props.children.props.children).toBe(SWELL_UNAVAILABLE);
    expect(announce).toHaveBeenCalledWith(SWELL_UNAVAILABLE);
  });
});
