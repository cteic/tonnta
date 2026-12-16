import type { Metadata } from 'next';

import { AppFooter } from '@/components/app-footer';
import { SurfMap } from '@/components/surf-map';
import { indexingMetadata } from '@/lib/page-metadata';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Ireland surf map',
    alternates: { canonical: '/map' },
    ...(await indexingMetadata()),
  };
}

export default function MapPage() {
  return (
    <>
      <SurfMap />
      <AppFooter />
    </>
  );
}
