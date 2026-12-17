/**
 * Wave energy in kilojoules: a deep-water estimate for one metre of crest
 * across one wavelength. It is not power, and not a reading at the beach.
 *
 * Mean energy density (rho g Hs^2 / 16) times deep-water wavelength
 * (g T^2 / 2 pi). The forecast's mean period stands in for the wavelength's.
 */
export function estimateWaveEnergyKj(heightM: number, meanPeriodS: number): number | undefined {
  if (!Number.isFinite(heightM) || heightM < 0) return undefined;
  if (!Number.isFinite(meanPeriodS) || meanPeriodS <= 0) return undefined;
  const estimate = (1025 * 9.81 ** 2 * heightM ** 2 * meanPeriodS ** 2) / (32 * Math.PI * 1000);
  return Number.isFinite(estimate) ? estimate : undefined;
}
