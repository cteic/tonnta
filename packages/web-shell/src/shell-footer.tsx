'use client';

import type { ReactNode } from 'react';

import { useAppTheme } from './themes/theme-context';

export interface ShellLink {
  label: string;
  href: string;
}

interface ShellFooterProps {
  /** Shown first, in order, on one line that wraps. */
  links: readonly ShellLink[];
  /** The closing line: product identity, data credits and safety notice. */
  notice: string;
  /** Draws one link. A site passes its router's link so moving between its pages stays in-page. */
  renderLink?: (link: ShellLink) => ReactNode;
}

export function ShellFooter({ links, notice, renderLink }: ShellFooterProps) {
  const { tokens } = useAppTheme().theme;
  return (
    <footer
      style={{
        maxWidth: 720,
        margin: '0 auto',
        padding: '24px 16px 40px',
        borderTop: `1px solid ${tokens.border}`,
      }}
    >
      <nav aria-label="Footer">
        <ul
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px 20px',
            listStyle: 'none',
            margin: '0 0 14px',
            padding: 0,
            fontSize: 13,
          }}
        >
          {links.map((link) => (
            <li key={link.href}>
              {renderLink === undefined ? (
                <a href={link.href} style={{ color: tokens.textSoft }}>
                  {link.label}
                </a>
              ) : (
                renderLink(link)
              )}
            </li>
          ))}
        </ul>
      </nav>
      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: tokens.textSubtle }}>{notice}</p>
    </footer>
  );
}
