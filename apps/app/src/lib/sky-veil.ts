export interface SkyVeilTint {
  colour: string;
  opacity: number;
}

export function skyVeilTint(sky: string, night: boolean): SkyVeilTint | undefined {
  if (sky === 'clear' || sky === 'partial') return undefined;
  return { colour: night ? '#24354D' : '#A1B5BE', opacity: sky === 'storm' ? 0.55 : 0.32 };
}
