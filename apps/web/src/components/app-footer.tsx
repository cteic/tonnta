'use client';

import Link from 'next/link';

import { ShellFooter, useAppTheme } from '@tonnta/web-shell';

import { APP_IDENTITY } from '@/lib/spot-links';

export const FOOTER_LINKS = [
  { label: 'About this information', href: '/about' },
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
] as const;

type FooterPath = (typeof FOOTER_LINKS)[number]['href'];

function isFooterPath(href: string): href is FooterPath {
  return FOOTER_LINKS.some((link) => link.href === href);
}

export function AppFooter() {
  const { tokens } = useAppTheme().theme;
  return (
    <ShellFooter
      links={FOOTER_LINKS}
      renderLink={({ label, href }) =>
        isFooterPath(href) ? (
          <Link href={href} style={{ color: tokens.textSoft }}>
            {label}
          </Link>
        ) : null
      }
      notice={`${APP_IDENTITY.name} · ${APP_IDENTITY.label}. Data: Marine Institute (CC BY 4.0), Met Éireann, Open-Meteo (CC BY 4.0), NOAA GFS-Wave (swell map). Forecasts are open-water estimates; breaking waves at the beach are often smaller. This is information, not advice. In an emergency call 112 or 999 and ask for the Coast Guard.`}
    />
  );
}
