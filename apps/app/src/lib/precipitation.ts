interface PrecipitationMark {
  x: number;
  y: number;
}

/** How many drops or flakes the sky draws. */
export const PRECIPITATION_MARKS = 74;

/** Where each drop or flake sits in a sky of this size. The same on every draw, so nothing jumps. */
export function precipitationMarks(width: number, height: number): PrecipitationMark[] {
  return Array.from({ length: PRECIPITATION_MARKS }, (_, i) => ({
    x: (((i * 37) % 101) * width) / 100,
    y: (((i * 17) % 98) * height) / 100,
  }));
}
