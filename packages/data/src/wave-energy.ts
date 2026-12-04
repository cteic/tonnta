/**
 * A deep-water energy estimate, not power or a prediction of breaking surf.
 * Significant-wave mean energy density (rho*g*Hs²/16) × deep-water
 * wavelength (g*T²/(2*pi)) × one metre of crest, then joules to kilojoules.
 * The forecast's mean period is a proxy for this representative wavelength.
 */
export function estimateWaveEnergyKj(heightM: number, meanPeriodS: number): number | undefined {
  if (!Number.isFinite(heightM) || heightM < 0 || !Number.isFinite(meanPeriodS) || meanPeriodS <= 0)
    return undefined;
  const estimate = (1025 * 9.81 ** 2 * heightM ** 2 * meanPeriodS ** 2) / (32 * Math.PI * 1000);
  return Number.isFinite(estimate) ? Math.round(estimate) : undefined;
}
