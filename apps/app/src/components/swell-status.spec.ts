import { describe, expect, it, vi } from 'vitest';

const announce = vi.fn();
vi.mock('react-native', () => ({
  AccessibilityInfo: { announceForAccessibility: announce },
  View: 'View',
}));
vi.mock('./screen', () => ({ Body: 'Body' }));
vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return { ...actual, useEffect: (effect: () => void) => effect() };
});

const { SwellStatus, SWELL_UNAVAILABLE } = await import('./swell-status');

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
});
