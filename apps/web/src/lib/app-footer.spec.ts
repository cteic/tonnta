import { createElement } from 'react';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ThemeProvider } from '@tonnta/web-shell';

import { AppFooter } from '@/components/app-footer';

function renderFooter(spotId: string): string {
  return renderToStaticMarkup(
    createElement(ThemeProvider, { children: createElement(AppFooter, { spotId }) })
  );
}

describe('Tonnta surf footer', () => {
  it('uses short footer navigation labels and keeps the selected spot in links', () => {
    const html = renderFooter('strandhill');
    expect(html).toContain('aria-label="Footer"');
    expect(
      Array.from(html.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g), (match) => match.slice(1))
    ).toEqual([
      ['/log?spot=strandhill', 'Beach checks'],
      ['/swell', 'Swell map'],
      ['/about', 'About'],
      ['https://snamh.app/s/strandhill', 'Snámh'],
      ['/privacy', 'Privacy'],
      ['/terms', 'Terms'],
    ]);
  });

  it('keeps credits and emergency information after the navigation', () => {
    const html = renderFooter('donabate');
    const notice = html.slice(html.indexOf('</nav>'));
    expect(notice).toContain('Marine Institute (CC BY 4.0)');
    expect(notice).toContain('Met Éireann');
    expect(notice).toContain('Open-Meteo (CC BY 4.0)');
    expect(notice).toContain('NOAA GFS-Wave');
    expect(notice).toContain('Open-water forecasts, not measured breaking waves.');
    expect(notice).toContain('112 or 999 and ask for the Coast Guard.');
  });
});
