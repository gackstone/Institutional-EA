import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type Theme = 'dark' | 'light';
export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextType {
  theme: Theme;
  mode: ThemeMode;
  setTheme: (nextTheme: ThemeMode) => void;
  setMode: (nextMode: ThemeMode) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = 'arcadefx_theme';
const LEGACY_STORAGE_KEY = 'alpha_coach_theme';
const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 365 days

function getSystemTheme(): Theme {
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function readSavedThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // Fall through to cookie check
  }
  try {
    if (typeof document !== 'undefined' && document.cookie) {
      const match = document.cookie.match(/(?:^|;\s*)(?:arcadefx_theme|alpha_coach_theme)=(light|dark|system)/);
      if (match && (match[1] === 'light' || match[1] === 'dark' || match[1] === 'system')) {
        return match[1] as ThemeMode;
      }
    }
  } catch {
    // Ignore
  }
  return 'light';
}

function applyThemeToDocument(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
    root.style.colorScheme = 'light';
  }
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    const initialMode = readSavedThemeMode();
    const resolvedTheme = initialMode === 'system' ? getSystemTheme() : initialMode;
    applyThemeToDocument(resolvedTheme);
    return initialMode;
  });

  const [resolvedTheme, setResolvedTheme] = useState<Theme>(() => {
    return mode === 'system' ? getSystemTheme() : mode;
  });

  // Keep resolved theme in sync with mode and system appearance
  useEffect(() => {
    const updateTheme = () => {
      const active = mode === 'system' ? getSystemTheme() : mode;
      setResolvedTheme(active);
      applyThemeToDocument(active);
    };

    updateTheme();

    if (mode === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => updateTheme();
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
      } else if (mediaQuery.addListener) {
        mediaQuery.addListener(handleChange);
        return () => mediaQuery.removeListener(handleChange);
      }
    }
  }, [mode]);

  // Persist mode to localStorage & cookie across both current and legacy keys
  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
      window.localStorage.setItem(LEGACY_STORAGE_KEY, mode);
    } catch {
      // Ignore storage quota errors
    }
    try {
      const secureFlag = window.location?.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${THEME_STORAGE_KEY}=${mode}; Max-Age=${THEME_COOKIE_MAX_AGE}; Path=/; SameSite=Lax${secureFlag}`;
      document.cookie = `${LEGACY_STORAGE_KEY}=${mode}; Max-Age=${THEME_COOKIE_MAX_AGE}; Path=/; SameSite=Lax${secureFlag}`;
    } catch {
      // Ignore cookie errors
    }
  }, [mode]);

  const setMode = useCallback((nextMode: ThemeMode) => {
    setModeState(nextMode);
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setModeState(nextTheme);
  }, []);

  // Intuitive binary toggle based on currently visible appearance
  const toggleTheme = useCallback(() => {
    setResolvedTheme((currentResolved) => {
      const nextTheme: Theme = currentResolved === 'dark' ? 'light' : 'dark';
      setModeState(nextTheme);
      applyThemeToDocument(nextTheme);
      return nextTheme;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme: resolvedTheme, mode, setTheme, setMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
