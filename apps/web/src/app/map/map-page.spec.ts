import { createElement } from 'react';
import type { ReactNode } from 'react';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { ThemeProvider } from '@tonnta/web-shell';

import AboutPage from '../about/page';
import MapPage from './page';

// The beach menu needs the app router, which a static render does not have.
vi.mock('@/components/spot-switcher', () => ({ SpotSwitcher: () => null }));

function render(page: () => ReactNode): string {
  return renderToStaticMarkup(createElement(ThemeProvider, { children: createElement(page) }));
}

describe('The site header on pages other than a beach', () => {
  it('stays at the top of the map, with Map marked as the current page', () => {
    const html = render(MapPage);
    expect(html.indexOf('<nav aria-label="Tonnta"')).toBeLessThan(html.indexOf('Surf map'));
    const mapLink = html.match(/<a[^>]*href="\/map"[^>]*>/)?.[0] ?? '';
    expect(mapLink).toContain('aria-current="page"');
    expect(html).not.toContain('← Tonnta');
    expect(html).toContain('<main style="max-width:720px');
  });

  it('layers the header above the page so its menus open on top', () => {
    const html = render(MapPage);
    const header = html.match(/<div style="[^"]*view-transition-name:site-header[^"]*"/)?.[0] ?? '';
    expect(header).toContain('position:relative');
    expect(header).toContain('z-index:50');
  });

  it('is the same header on the about page, with nothing marked current', () => {
    const html = render(AboutPage);
    expect(html).toContain('<nav aria-label="Tonnta"');
    expect(html).not.toContain('aria-current="page"');
  });
});
