import { describe, expect, it } from 'vitest';

import { searchSpots } from './spot-search';

const spots = [
  { id: 'lahinch', name: 'Lahinch', irishName: 'Trá an Leachta', region: 'County Clare' },
  { id: 'strandhill', name: 'Strandhill', region: 'County Sligo' },
  { id: 'keel-achill', name: 'Keel, Achill', irishName: 'An Caol', region: 'County Mayo' },
];

describe('searchSpots', () => {
  it.each([
    ['  STRANDhill  ', 'strandhill'],
    ['sligo', 'strandhill'],
    ['tra an leachta', 'lahinch'],
    ['TRÁ AN LEACHTA', 'lahinch'],
    ['clare leachta', 'lahinch'],
    ['keel-achill', 'keel-achill'],
  ])('finds %s within the supplied catalogue', (query, expected) => {
    expect(searchSpots(spots, query).map((spot) => spot.id)).toEqual([expected]);
  });

  it('keeps the original order when the query is blank', () => {
    expect(searchSpots(spots, '  ')).toEqual(spots);
  });

  it('returns no matches for a location outside the catalogue', () => {
    expect(searchSpots(spots, 'Fuerteventura')).toEqual([]);
  });
});
