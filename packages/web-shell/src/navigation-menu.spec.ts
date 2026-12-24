import type * as React from 'react';
import { createElement } from 'react';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { THEMES } from './themes/registry';
import { ThemeProvider } from './themes/theme-context';

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof React>();
  return {
    ...react,
    useState: (initial: unknown) =>
      initial === false ? [true, () => undefined] : react.useState(initial),
  };
});

const { NavigationMenu, menuBounds } = await import('./navigation-menu');

function openMenuStyle(themeId: (typeof THEMES)[number]['id']): string | undefined {
  const html = renderToStaticMarkup(
    createElement(ThemeProvider, {
      initialThemeId: themeId,
      children: createElement(NavigationMenu, {
        title: 'Spot',
        menuLabel: 'Spots',
        children: createElement('button', { type: 'button' }, 'Donabate'),
      }),
    })
  );
  const menu = /<div[^>]*role="menu"[^>]*>/.exec(html)?.[0];
  return menu === undefined ? undefined : /style="([^"]*)"/.exec(menu)?.[1];
}

describe('Navigation menus', () => {
  it('uses opaque menus for every theme', () => {
    for (const { id } of THEMES)
      expect(openMenuStyle(id), id).toMatch(/(?:^|;)background:#[0-9a-f]{6}(?:;|$)/i);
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
