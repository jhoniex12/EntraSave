import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance as NativeAppearance, Platform, useColorScheme } from 'react-native';
import { preferences } from '@/lib/storage';

/** The website's design tokens (client/src/index.css), light and dark. Never hard-code a colour. */
const light = {
  page: '#F6F8F5',
  card: '#FFFFFF',
  soft: '#ECF2EE',
  ink: '#102B24',
  ink2: '#3C5049',
  muted: '#5C6D67',
  line: 'rgba(7, 48, 34, 0.10)',
  lineStrong: 'rgba(16, 43, 36, 0.18)',
  forest: '#064C39',
  onForest: '#FFFFFF',
  money: '#017751',
  onMoney: '#FFFFFF',
  chart: '#05A26E',
  down: '#D23F45',
  warn: '#B47800',
};
export type Palette = typeof light;

const dark: Palette = {
  page: '#0C1716',
  card: '#152321',
  soft: '#21312E',
  ink: '#F1F8F5',
  ink2: '#C9DAD3',
  muted: '#A1B5AE',
  line: 'rgba(255, 255, 255, 0.10)',
  lineStrong: 'rgba(255, 255, 255, 0.20)',
  forest: '#88EAC4',
  onForest: '#08271F',
  money: '#34C48B',
  onMoney: '#06281B',
  chart: '#4CD7A1',
  down: '#FF6B70',
  warn: '#F6B100',
};

/** Brand colours of the splash, the same in both schemes. */
export const SPLASH = { light: '#064C39', dark: '#053527', glow: '#34C48B' };

export type AppearanceSetting = 'system' | 'light' | 'dark';

interface ThemeValue {
  colors: Palette;
  scheme: 'light' | 'dark';
  appearance: AppearanceSetting;
  setAppearance: (value: AppearanceSetting) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [appearance, setState] = useState<AppearanceSetting>('system');

  useEffect(() => {
    void preferences.get('appearance').then((saved) => {
      if (saved === 'light' || saved === 'dark' || saved === 'system') setState(saved);
    });
  }, []);

  // On phones the override also restyles native parts (date pickers, alerts, keyboards).
  useEffect(() => {
    if (Platform.OS !== 'web') NativeAppearance.setColorScheme(appearance === 'system' ? 'auto' : appearance);
  }, [appearance]);

  const setAppearance = useCallback((value: AppearanceSetting) => {
    setState(value);
    void preferences.set('appearance', value);
  }, []);

  const scheme: 'light' | 'dark' = appearance === 'system' ? (system === 'dark' ? 'dark' : 'light') : appearance;
  const value = useMemo(
    () => ({ colors: scheme === 'dark' ? dark : light, scheme, appearance, setAppearance }),
    [scheme, appearance, setAppearance],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme outside ThemeProvider');
  return value;
}
