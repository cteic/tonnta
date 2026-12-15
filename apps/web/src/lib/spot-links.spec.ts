import { describe, expect, it } from 'vitest';

import { DEFAULT_SPOT_ID, SPOTS } from '@tonnta/data';

import { buildSitemapEntries } from './discoverability';
import { diaryBeachOptions, spotPath, SURF_SPOTS, swimSpotUrl } from './spot-links';

describe('Surf site links', () => {
  it('offers all Irish spots in the surf picker without removing stored IDs', () => {
    expect(SURF_SPOTS).toEqual(SPOTS.filter((spot) => spot.country === 'IE'));
    expect(SPOTS.map((spot) => spot.id)).toEqual(
      expect.arrayContaining(['el-cotillo', 'corralejo'])
    );
  });

  it('keeps a linked beach outside Ireland in the diary list beside the Irish beaches', () => {
    expect(diaryBeachOptions('donabate')).toEqual(SURF_SPOTS);
    expect(diaryBeachOptions('not-a-spot')).toEqual(SURF_SPOTS);
    expect(diaryBeachOptions('el-cotillo').map((spot) => spot.id)).toEqual([
      'el-cotillo',
      ...SURF_SPOTS.map((spot) => spot.id),
    ]);
  });

  it('keeps existing surf links', () => {
    expect(spotPath(DEFAULT_SPOT_ID)).toBe('/');
    for (const spot of SPOTS.filter((entry) => entry.id !== DEFAULT_SPOT_ID)) {
      expect(spotPath(spot.id)).toBe(`/s/${spot.id}`);
    }
  });

  it('sends swimmers to the same spot on the swim site', () => {
    expect(swimSpotUrl(DEFAULT_SPOT_ID)).toBe('https://snamh.app/');
    expect(swimSpotUrl('el-cotillo')).toBe('https://snamh.app/s/el-cotillo');
  });

  it('publishes no swimming pages in the surf sitemap', () => {
    const urls = buildSitemapEntries('https://tonnta.surf', new Date()).map((entry) => entry.url);
    expect(urls.some((url) => url.includes('/swim'))).toBe(false);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
