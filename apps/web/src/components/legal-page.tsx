'use client';

import type { CSSProperties, ReactNode } from 'react';

import { useAppTheme } from '@tonnta/web-shell';

import { SitePage } from '@/components/site-page';

const PAGE: CSSProperties = {
  maxWidth: 720,
  margin: '0 auto',
  padding: '24px 16px 64px',
  fontSize: 16,
  lineHeight: 1.6,
};

const HEADING: CSSProperties = {
  fontFamily: "'Clash Display', sans-serif",
  fontWeight: 700,
};

const MUTED: CSSProperties = { fontSize: 14 };

interface LegalPageProps {
  title: string;
  updated: string;
  children: ReactNode;
}

/** The plain reading layout shared by the privacy policy and the terms. */
export function LegalPage({ title, updated, children }: LegalPageProps) {
  const { tokens } = useAppTheme().theme;
  return (
    <SitePage>
      <main style={{ ...PAGE, color: tokens.text }}>
        <h1 style={{ ...HEADING, color: tokens.text, fontSize: 36, margin: 0 }}>{title}</h1>
        <p style={{ ...MUTED, color: tokens.textMuted }}>Last updated {updated}</p>
        {children}
      </main>
    </SitePage>
  );
}

interface LegalSectionProps {
  title: string;
  children: ReactNode;
}

export function LegalSection({ title, children }: LegalSectionProps) {
  const { tokens } = useAppTheme().theme;
  return (
    <section style={{ marginTop: 40 }}>
      <h2 style={{ ...HEADING, color: tokens.text, fontSize: 22, margin: '0 0 12px' }}>{title}</h2>
      {children}
    </section>
  );
}
