import { swellText } from '@tonnta/feature-hourly-waves';
import type { HourlyConditions } from '@tonnta/types';

import { formatHour } from './format';

export interface SeaComponentLine {
  /** Which part of the sea the line names. It also picks the line's colour. */
  part: 'combined' | 'primary' | 'secondary' | 'wind';
  text: string;
}

export const NO_SEA_COMPONENTS = 'Swell and wind waves: not available';

/**
 * The hour's combined sea, then each part the model sent, every line named so
 * a part is never read as the whole. A part that was not sent says so.
 */
export function seaComponentLines(conditions: HourlyConditions | undefined): SeaComponentLine[] {
  if (conditions === undefined) return [];
  const combined: SeaComponentLine = {
    part: 'combined',
    text: `Combined sea ${swellText({
      heightM: conditions.waveHeightM,
      periodS: conditions.wavePeriodS,
      directionDeg: conditions.waveDirectionDeg,
    })}`,
  };
  const { primarySwell, secondarySwell, windWaves } = conditions;
  if (primarySwell === undefined && secondarySwell === undefined && windWaves === undefined) {
    return [combined, { part: 'combined', text: NO_SEA_COMPONENTS }];
  }
  return [
    combined,
    { part: 'primary', text: `Primary ${swellText(primarySwell)}` },
    { part: 'secondary', text: `Secondary ${swellText(secondarySwell)}` },
    { part: 'wind', text: `Wind waves ${swellText(windWaves)}` },
  ];
}

/** When the forecast was read from its source, for example "Model estimates read 11:55". */
export function seaFreshnessLine(readAt: number, timezone: string): string {
  return `Model estimates read ${formatHour(new Date(readAt).toISOString(), timezone)}`;
}
