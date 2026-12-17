'use client';

import { useRouter } from 'next/navigation';

import { SpotMenu } from '@tonnta/web-shell';

import { spotPath, SURF_SPOTS } from '@/lib/spot-links';

/** Donabate lives at `/`; every other spot at `/s/<id>`. */
export function SpotSwitcher({ activeSpotId }: { activeSpotId: string | undefined }) {
  const router = useRouter();
  return (
    <SpotMenu
      spots={SURF_SPOTS}
      activeSpotId={activeSpotId}
      onSelect={(spotId) => {
        router.push(spotPath(spotId));
      }}
    />
  );
}
