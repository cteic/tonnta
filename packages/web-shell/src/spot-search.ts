export interface SearchableSpot {
  id: string;
  name: string;
  region: string;
  irishName?: string;
}

function normalise(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Search only the caller's published catalogue, never the global spot registry. */
export function searchSpots<T extends SearchableSpot>(spots: readonly T[], query: string): T[] {
  const words = normalise(query).split(' ').filter(Boolean);
  return spots.filter(({ id, name, region, irishName }) => {
    const key = normalise([name, region, irishName ?? '', id].join(' '));
    return words.every((word) => key.includes(word));
  });
}
