'use client';

import { useRouter } from 'next/navigation';

import { SpotMenu } from '@tonnta/web-shell';

import { spotPath } from '@/lib/spot-links';
import { PUBLIC_SURF_SPOTS } from '@/lib/surf-spots';

/** Donabate lives at `/`; every other spot at `/s/<id>`. */
export function SpotSwitcher({ activeSpotId }: { activeSpotId: string }) {
  const router = useRouter();
  return (
    <SpotMenu
      activeSpotId={activeSpotId}
      spots={PUBLIC_SURF_SPOTS}
      onSelect={(spotId) => {
        router.push(spotPath(spotId));
      }}
    />
  );
}
