'use client';

import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useState } from 'react';

import type { AppTheme, ThemeId } from './registry';
import { DEFAULT_THEME_ID, getTheme, resolveThemeId } from './registry';

const STORAGE_KEY = 'tonnta-theme';

interface ThemeContextValue {
  theme: AppTheme;
  setThemeId: (id: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

interface ThemeProviderProps {
  children: ReactNode;
  /** The look before the stored choice loads, and the look for server-rendered output. */
  initialThemeId?: ThemeId;
}

export function ThemeProvider({ children, initialThemeId = DEFAULT_THEME_ID }: ThemeProviderProps) {
  const [themeId, setThemeId] = useState<ThemeId>(initialThemeId);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored !== null) setThemeId(resolveThemeId(stored));
    } catch {
      // Storage can be blocked; the theme still lives in the shared layout.
    }
  }, []);

  const theme = getTheme(themeId);

  useEffect(() => {
    document.body.style.background = theme.tokens.bg;
    document.body.style.color = theme.tokens.text;
  }, [theme]);

  function update(id: ThemeId): void {
    setThemeId(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Keep using the selected look for this browser session.
    }
  }

  return (
    <ThemeContext.Provider value={{ theme, setThemeId: update }}>{children}</ThemeContext.Provider>
  );
}

export function useAppTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (value === undefined) {
    throw new Error('useAppTheme must be used inside ThemeProvider');
  }
  return value;
}
