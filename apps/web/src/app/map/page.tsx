import type { Metadata } from 'next';

import { SitePage } from '@/components/site-page';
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
    <SitePage onMap>
      <SurfMap />
    </SitePage>
  );
}
