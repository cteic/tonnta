'use client';

import Link from 'next/link';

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
}

/** Links on this site move within the page; links elsewhere load the other site. */
function FooterLink({ label, href }: ShellLink) {
  const { tokens } = useAppTheme().theme;
  const style = { color: tokens.textSoft };
  return href.startsWith('/') ? (
    <Link href={href} style={style}>
      {label}
    </Link>
  ) : (
    <a href={href} style={style}>
      {label}
    </a>
  );
}

export function ShellFooter({ links, notice }: ShellFooterProps) {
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
              <FooterLink {...link} />
            </li>
          ))}
        </ul>
      </nav>
      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: tokens.textSubtle }}>{notice}</p>
    </footer>
  );
}
