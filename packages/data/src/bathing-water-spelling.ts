/**
 * Irish spellings the EPA list drops the fada from. Applied to the text shown
 * to people only: slugs come from the EPA name as published, so links keep
 * working. Self-contained so the registry generator can import it under Node's
 * type stripping.
 */
const CORRECTIONS: readonly (readonly [RegExp, string])[] = [
  [/\bDun Laoghaire\b/g, 'Dún Laoghaire'],
];

export function correctIrishSpelling(text: string): string {
  return CORRECTIONS.reduce(
    (result, [pattern, spelling]) => result.replace(pattern, spelling),
    text
  );
}
