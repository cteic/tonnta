export interface WaveColours {
  primary: string;
  secondary: string;
  combined: string;
  energy: string;
  foam: string;
}

/** The strip's colours for a light or a dark page. */
export function waveColours(light: boolean): WaveColours {
  return light
    ? {
        primary: '#276F64',
        secondary: '#664594',
        combined: '#3F5F6B',
        energy: '#7B3B19',
        foam: '#FFFFFF',
      }
    : {
        primary: '#AAD9CB',
        secondary: '#C1ADEA',
        combined: '#B7CBD1',
        energy: '#F6C67A',
        foam: '#F4FBF8',
      };
}
