import type { Metadata } from 'next';

import { SitePage } from '@/components/site-page';
import { SurfMap } from '@/components/surf-map';
import { pageMetadata } from '@/lib/page-metadata';

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: 'Ireland surf map',
    description:
      'A map of Irish surf spots with the forecast for each, and open-ocean swell by height, period and direction.',
    path: '/map',
  });
}

export default function MapPage() {
  return (
    <SitePage onMap>
      <SurfMap />
    </SitePage>
  );
}
