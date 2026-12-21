import { auditTheme } from '@cteic/tokens';
import { describe, expect, it } from 'vitest';

import type { ThemeTokens } from './registry';
import { CAIRT_FOUNDRY_THEME, EIRI_FOUNDRY_THEME, getTheme } from './registry';

/** The registry's hand-written values before the themes moved onto Foundry roles. */
const LEGACY_EIRI: ThemeTokens = {
  bg: '#0B161E',
  nav: '#0B161E',
  surface: '#10222B',
  border: '#1F3A46',
  accentBorder: 'rgba(232,163,61,0.4)',
  text: '#F2EDE4',
  textMuted: '#D5D5C9',
  textSoft: '#AEC0BD',
  textSubtle: '#6E8A90',
  accent: '#E8A33D',
  accentContrast: '#0C1B22',
  accentSoftBg: 'rgba(232,163,61,0.14)',
  positive: '#8FC1B5',
  danger: '#C4553B',
  dangerBorder: 'rgba(196,85,59,0.5)',
  dangerBg: 'rgba(196,85,59,0.12)',
  toggleActiveBg: '#E8ECEB',
  toggleActiveText: '#0C1B22',
  sea: { go: '#5E9A8C', maybe: '#557D86', flat: '#9FB8B3', blown: '#4A5A61' },
  heroGradient: 'linear-gradient(180deg, #10142E 0%, #16323B 55%, #1D3D44 100%)',
};

const LEGACY_CAIRT: ThemeTokens = {
  bg: '#EEF2EC',
  nav: '#EEF2EC',
  surface: 'rgba(255,255,255,0.72)',
  menuSurface: '#FAFBFA',
  border: '#B9C9C2',
  accentBorder: '#B8266B',
  text: '#12333E',
  textMuted: '#2E5561',
  textSoft: '#4D7280',
  textSubtle: '#5F7E89',
  accent: '#B8266B',
  accentContrast: '#FFFFFF',
  accentSoftBg: 'rgba(184,38,107,0.08)',
  positive: '#2E7D6B',
  danger: '#B3401F',
  dangerBorder: 'rgba(179,64,31,0.5)',
  dangerBg: 'rgba(179,64,31,0.07)',
  toggleActiveBg: '#12333E',
  toggleActiveText: '#EEF2EC',
  sea: { go: '#4D7280', maybe: '#9DB8C2', flat: '#B4C6C1', blown: '#77898E' },
  heroGradient: 'linear-gradient(180deg, #EEF2EC 0%, #E4EBE4 100%)',
};

describe('Foundry-backed themes', () => {
  it('keeps every Éirí token except the contrast fix to danger', () => {
    expect(getTheme('eiri').tokens).toEqual({ ...LEGACY_EIRI, danger: '#C65C43' });
  });

  it('keeps every An Chairt token except the contrast fix to positive', () => {
    expect(getTheme('cairt').tokens).toEqual({ ...LEGACY_CAIRT, positive: '#2D7A68' });
  });

  it('passes the Foundry contrast audit for Éirí', () => {
    expect(auditTheme(EIRI_FOUNDRY_THEME)).toEqual([]);
  });

  it('passes the Foundry contrast audit for An Chairt', () => {
    expect(auditTheme(CAIRT_FOUNDRY_THEME)).toEqual([]);
  });
});
