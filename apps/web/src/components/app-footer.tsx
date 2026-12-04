'use client';

import type { CSSProperties } from 'react';

import { useAppTheme } from '@tonnta/web-shell';

import { APP_IDENTITY, swimSpotUrl } from '@/lib/spot-links';

import styles from './app-footer.module.css';

export function AppFooter({ spotId = 'donabate' }: { spotId?: string }) {
  const {
    theme: { tokens },
  } = useAppTheme();
  const links = [
    { label: 'Beach checks', href: `/log?spot=${encodeURIComponent(spotId)}` },
    { label: 'Swell map', href: '/swell' },
    { label: 'About', href: '/about' },
    { label: 'Snámh', href: swimSpotUrl(spotId) },
    { label: 'Privacy', href: '/privacy' },
    { label: 'Terms', href: '/terms' },
  ];
  const colours = {
    '--footer-border': tokens.border,
    '--footer-link': tokens.textSoft,
    '--footer-notice': tokens.textMuted,
    '--footer-accent': tokens.accent,
  } as CSSProperties;

  return (
    <footer className={styles.footer} style={colours}>
      <nav className={styles.links} aria-label="Footer">
        {links.map(({ label, href }) => (
          <a key={href} href={href}>
            {label}
          </a>
        ))}
      </nav>
      <p className={styles.notice}>
        {APP_IDENTITY.name} · {APP_IDENTITY.label}. Data: Marine Institute (CC BY 4.0), Met Éireann,
        Open-Meteo (CC BY 4.0), NOAA GFS-Wave (swell map). Open-water forecasts, not measured
        breaking waves. This is information, not advice. In an emergency call 112 or 999 and ask for
        the Coast Guard.
      </p>
    </footer>
  );
}
