import type { ReactNode } from 'react';
import { ViewTransition } from 'react';

interface PageTransitionProps {
  children: ReactNode;
}

/** Fades one page into the next. Browsers without view transitions swap at once. */
export function PageTransition({ children }: PageTransitionProps) {
  return (
    <ViewTransition enter="tonnta-page" exit="tonnta-page" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
