import { describe, expect, it } from 'vitest';

import { DEFAULT_SPOT_ID, getSpot } from '@tonnta/data';

import { PUBLIC_SURF_SPOTS, publicSurfSpot } from './surf-spots';

describe('public surf spots', () => {
  it('contains Irish spots including the home beach and Strandhill', () => {
    expect(PUBLIC_SURF_SPOTS.every((spot) => spot.country === 'IE')).toBe(true);
    expect(publicSurfSpot(DEFAULT_SPOT_ID)?.name).toBe('Donabate');
    expect(publicSurfSpot('strandhill')?.region).toBe('County Sligo');
  });

  it.each(['el-cotillo', 'corralejo'])(
    'keeps %s in the shared registry but not the public catalogue',
    (id) => {
      expect(publicSurfSpot(id)).toBeUndefined();
      expect(getSpot(id)?.id).toBe(id);
    }
  );
});
