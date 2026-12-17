import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ShellFooter } from './shell-footer';
import { PRELOADED_FONTS } from './shell-root';
import { SpotMenu } from './spot-menu';
import { ThemeProvider } from './themes/theme-context';

describe('Web shell', () => {
  it('renders the footer links in order, then the notice', () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <ShellFooter
          links={[
            { label: 'Beach checks', href: '/log?spot=donabate' },
            { label: 'Open the swimming app', href: 'https://snamh.app/' },
          ]}
          notice="Sea state is advice, not a lifeguard."
        />
      </ThemeProvider>
    );
    const order = ['/log?spot=donabate', 'https://snamh.app/', 'not a lifeguard'].map((text) =>
      html.indexOf(text)
    );
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('lays the links out as one list, and lets a site draw its own links', () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <ShellFooter
          links={[
            { label: 'About', href: '/about' },
            { label: 'Water Safety Ireland', href: 'https://watersafety.ie/' },
          ]}
          notice="Information, not advice."
          renderLink={(link) => <b key={link.href}>{link.label}</b>}
        />
      </ThemeProvider>
    );
    expect(html).toContain('<nav aria-label="Footer"><ul');
    expect(html.match(/<li>/g)).toHaveLength(2);
    expect(html).toContain('<li><b>About</b></li>');
    expect(html).not.toContain('<a ');
  });

  it('renders the spot menu closed until opened', () => {
    const html = renderToStaticMarkup(
      <ThemeProvider>
        <SpotMenu activeSpotId="donabate" onSelect={() => undefined} />
      </ThemeProvider>
    );
    expect(html).toContain('aria-label="Change spot"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="menu"');
  });

  it('preloads only fonts served from the site root', () => {
    expect(PRELOADED_FONTS.every((href) => href.startsWith('/fonts/'))).toBe(true);
  });
});
