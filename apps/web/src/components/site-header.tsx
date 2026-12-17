'use client';

import Link from 'next/link';

import type { Spot } from '@tonnta/types';
import { ThemePicker, useAppTheme } from '@tonnta/web-shell';

import { SpotSwitcher } from '@/components/spot-switcher';
import { APP_IDENTITY } from '@/lib/spot-links';

interface SiteHeaderProps {
  /** The beach on screen. Left out on the map, which covers them all. */
  spot?: Pick<Spot, 'id' | 'name' | 'region'> | undefined;
  onMap?: boolean;
}

/** The bar at the top of the surf pages. It holds still while the page under it changes. */
export function SiteHeader({ spot, onMap = false }: SiteHeaderProps) {
  const {
    theme: { tokens },
  } = useAppTheme();
  return (
    <div
      style={{
        background: tokens.nav,
        viewTransitionName: 'site-header',
        // A view transition name makes the header its own layer, so its menus must sit above the page.
        position: 'relative',
        zIndex: 50,
      }}
    >
      <nav
        aria-label="Tonnta"
        style={{
          maxWidth: 720,
          margin: '0 auto',
          padding: '14px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Link
            href="/"
            style={{
              fontFamily: "'Clash Display', sans-serif",
              fontWeight: 600,
              fontSize: 22,
              letterSpacing: -0.5,
              color: tokens.text,
              textDecoration: 'none',
            }}
          >
            {APP_IDENTITY.name}
            <span style={{ color: tokens.accent }}>.</span>
          </Link>
          <span
            style={{
              fontFamily: "'Spline Sans Mono', monospace",
              fontSize: 12,
              color: tokens.textSoft,
            }}
          >
            {spot === undefined ? (
              APP_IDENTITY.label
            ) : (
              <>
                <span className="tonnta-region">{APP_IDENTITY.label} · </span>
                {spot.name}
              </>
            )}
            {spot === undefined ? null : <span className="tonnta-region"> · {spot.region}</span>}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Link
            href="/map"
            aria-current={onMap ? 'page' : undefined}
            style={{
              color: onMap ? tokens.accent : tokens.text,
              fontWeight: 600,
              fontSize: 14,
              padding: '10px 6px',
            }}
          >
            Map
          </Link>
          <SpotSwitcher activeSpotId={spot?.id} />
          <ThemePicker />
        </div>
      </nav>
    </div>
  );
}
