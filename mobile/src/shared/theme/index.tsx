/**
 * Design system entry (Task 9): tokens + light/dark colors + hooks.
 *
 *   const { colors } = useTheme();
 *   const useStyles = makeStyles((colors, shadows) => ({ card: { backgroundColor: colors.surface } }));
 *   const styles = useStyles();
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

import { palettes, type ThemeColors } from './colors';

export * from './tokens';
export { voicePalette, type ThemeColors } from './colors';

export type ColorScheme = 'light' | 'dark';

function makeShadows(colors: ThemeColors) {
  return {
    buttonGlow: {
      shadowColor: colors.violet,
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.3,
      shadowRadius: 12,
      elevation: 8,
    },
    logoGlow: {
      shadowColor: colors.violet,
      shadowOffset: { width: 0, height: 18 },
      shadowOpacity: 0.22,
      shadowRadius: 20,
      elevation: 10,
    },
    card: {
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
      elevation: 2,
    },
  } as const;
}

export type Shadows = ReturnType<typeof makeShadows>;

export type Theme = {
  scheme: ColorScheme;
  colors: ThemeColors;
  shadows: Shadows;
};

export function buildTheme(scheme: ColorScheme): Theme {
  const colors = palettes[scheme];
  return { scheme, colors, shadows: makeShadows(colors) };
}

const themes = { light: buildTheme('light'), dark: buildTheme('dark') } as const;

const ThemeContext = createContext<Theme | null>(null);

/** Follows the phone's light/dark setting. `scheme` forces one (tests, the components gallery). */
export function ThemeProvider({ children, scheme }: { children: ReactNode; scheme?: ColorScheme }) {
  const system = useColorScheme();
  const active: ColorScheme = scheme ?? (system === 'dark' ? 'dark' : 'light');
  return <ThemeContext.Provider value={themes[active]}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext) ?? themes.light;
}

/** Styles that follow the theme. Call the returned hook inside the component. */
type StyleInput = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<T extends StyleInput>(build: (colors: ThemeColors, shadows: Shadows) => T & StyleInput) {
  const cache = new Map<ColorScheme, Readonly<T>>();

  return function useStyles(): Readonly<T> {
    const theme = useTheme();
    return useMemo(() => {
      const cached = cache.get(theme.scheme);
      if (cached) return cached;
      const styles = StyleSheet.create(build(theme.colors, theme.shadows));
      cache.set(theme.scheme, styles);
      return styles;
    }, [theme]);
  };
}
