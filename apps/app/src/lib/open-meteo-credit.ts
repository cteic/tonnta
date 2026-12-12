/**
 * The credit Open-Meteo's licence asks for: a link to them next to their data,
 * and a link to the CC BY 4.0 licence. https://open-meteo.com/en/licence
 */
export const OPEN_METEO_CREDIT_LINKS = [
  { label: 'Open-Meteo', url: 'https://open-meteo.com/', testID: 'open-meteo-link' },
  {
    label: 'CC BY 4.0',
    url: 'https://creativecommons.org/licenses/by/4.0/',
    testID: 'open-meteo-licence-link',
  },
] as const;
