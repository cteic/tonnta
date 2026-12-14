import { describe, expect, it } from 'vitest';

import { menuBounds } from './navigation-menu';
import { THEMES } from './themes/registry';

describe('Navigation menus', () => {
  it('uses opaque menus for every theme', () => {
    for (const { tokens } of THEMES)
      expect(tokens.menuSurface ?? tokens.surface).toMatch(/^#[0-9a-f]{6}$/i);
  });
  it('fits a wrapped left-hand trigger on a narrow phone', () => {
    expect(menuBounds({ right: 75, bottom: 112 }, 300, 640)).toEqual({
      width: 276,
      left: 12,
      top: 120,
      maxHeight: 508,
    });
  });
  it('caps the scrolling panel above the viewport edge in landscape', () => {
    const bounds = menuBounds({ right: 550, bottom: 114 }, 568, 240);
    expect(bounds.top + bounds.maxHeight).toBe(228);
    expect(bounds.left + bounds.width).toBe(550);
    expect(bounds.maxHeight).toBeGreaterThan(100);
  });
});
