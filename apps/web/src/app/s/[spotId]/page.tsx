import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { DEFAULT_SPOT_ID, getSpot } from '@tonnta/data';
import { JsonLd } from '@tonnta/web-shell';

import { SpotScreen } from '@/components/spot-screen';
import { indexingMetadata, pageMetadata } from '@/lib/page-metadata';
import { spotPath } from '@/lib/spot-links';
import { buildSpotGraph } from '@/lib/structured-data';

export const dynamic = 'force-dynamic';

interface SpotPageProps {
  params: Promise<{ spotId: string }>;
}

/**
 * These URLs are in the sitemap, so they need the same per-host indexing
 * directives every other public page gets. The default spot canonicalises to
 * `/`, which serves the same screen.
 */
export async function generateMetadata({ params }: SpotPageProps): Promise<Metadata> {
  const { spotId } = await params;
  const spot = getSpot(spotId);
  if (spot === undefined) {
    return indexingMetadata();
  }
  return pageMetadata({
    title: `${spot.name} surf conditions`,
    description: `Live surf conditions for ${spot.name}, ${spot.region}: wave height, wind, tides and buoy readings.`,
    path: spotPath(spot.id),
  });
}

export default async function SpotPage({ params }: SpotPageProps) {
  const { spotId } = await params;
  const spot = getSpot(spotId);
  if (spot === undefined) {
    notFound();
  }
  return (
    <>
      <SpotScreen spotId={spotId} />
      {spot.id === DEFAULT_SPOT_ID ? null : <JsonLd data={buildSpotGraph(spot)} />}
    </>
  );
}
