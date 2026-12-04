import type { CSSProperties, ReactNode } from 'react';

const PAGE: CSSProperties = {
  maxWidth: 720,
  margin: '0 auto',
  padding: '48px 20px 96px',
  color: '#C9D4D2',
  fontSize: 16,
  lineHeight: 1.6,
};

const HEADING: CSSProperties = {
  fontFamily: "'Clash Display', sans-serif",
  fontWeight: 700,
  color: '#E8ECEB',
};

const MUTED: CSSProperties = { color: '#6E8A90', fontSize: 14 };

interface LegalPageProps {
  title: string;
  updated: string;
  children: ReactNode;
}

/** The plain reading layout shared by the privacy policy and the terms. */
export function LegalPage({ title, updated, children }: LegalPageProps) {
  return (
    <main style={PAGE}>
      <h1 style={{ ...HEADING, fontSize: 36, margin: 0 }}>{title}</h1>
      <p style={MUTED}>Last updated {updated}</p>
      {children}
    </main>
  );
}

interface LegalSectionProps {
  title: string;
  children: ReactNode;
}

export function LegalSection({ title, children }: LegalSectionProps) {
  return (
    <section style={{ marginTop: 40 }}>
      <h2 style={{ ...HEADING, fontSize: 22, margin: '0 0 12px' }}>{title}</h2>
      {children}
    </section>
  );
}
