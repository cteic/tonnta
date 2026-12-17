import type { ReactNode } from 'react';

import type { Spot } from '@tonnta/types';

import { AppFooter } from '@/components/app-footer';
import { PageTransition } from '@/components/page-transition';
import { SiteHeader } from '@/components/site-header';

interface SitePageProps {
  children: ReactNode;
  /** The beach a page is about. Pages about no one beach leave it out. */
  spot?: Pick<Spot, 'id' | 'name' | 'region'>;
  /** Marks the header's Map link as the page you are on. */
  onMap?: boolean;
}

/** Every surf page: the header that holds still, the page, then the footer. */
export function SitePage({ children, spot, onMap = false }: SitePageProps) {
  return (
    <PageTransition>
      <SiteHeader spot={spot} onMap={onMap} />
      {children}
      <AppFooter />
    </PageTransition>
  );
}
