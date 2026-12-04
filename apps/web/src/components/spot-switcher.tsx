'use client';

import { useState, useTransition } from 'react';

import { useRouter } from 'next/navigation';

import { SpotMenu } from '@tonnta/web-shell';

import { spotPath } from '@/lib/spot-links';
import { PUBLIC_SURF_SPOTS } from '@/lib/surf-spots';

/** Donabate lives at `/`; every other spot at `/s/<id>`. */
export function SpotSwitcher({ activeSpotId }: { activeSpotId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [targetSpotId, setTargetSpotId] = useState<string>();
  return (
    <SpotMenu
      activeSpotId={activeSpotId}
      spots={PUBLIC_SURF_SPOTS}
      deferCloseOnSelect
      pendingSpotId={isPending ? targetSpotId : undefined}
      onSelect={(spotId) => {
        setTargetSpotId(spotId);
        startTransition(() => {
          router.push(spotPath(spotId), { scroll: false });
        });
      }}
    />
  );
}
