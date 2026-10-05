import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { useColorScheme } from "nativewind";
import palette from "./palette";

// The app's colours for code that can't take a class name: icon colours,
// shadows, ActivityIndicator, placeholderTextColor, native props. Use the
// matching class (`bg-card`, `text-text-primary`) wherever a class works.

export type ThemeColors = typeof palette.light;
export type ColorSchemeName = "light" | "dark";

// Typed here so a token missing from the dark palette fails the typecheck.
const COLORS: Record<ColorSchemeName, ThemeColors> = palette;

const SHADOWS = {
  light: {
    /** Lifts a card off the cream surface. */
    card: { boxShadow: "0px 2px 10px rgba(122, 74, 54, 0.06)" },
    /** Small round buttons that sit on a card, like the time stepper's arrows. */
    raised: { boxShadow: "0px 1px 4px rgba(122, 74, 54, 0.12)" },
    /** Buttons that float over the content, like Home's Add button. */
    floating: { boxShadow: "0px 4px 12px rgba(0, 0, 0, 0.15)" },
    /** Cast upward, by bars along the bottom edge. */
    bottomBar: { boxShadow: "0px -3px 12px rgba(122, 74, 54, 0.16)" },
    /** Big feature cards, like My Pets' portraits. */
    hero: { boxShadow: "0px 14px 28px rgba(122, 74, 54, 0.22)" },
  },
  // Warm-brown shadows vanish on dark surfaces; black ones still separate them.
  dark: {
    card: { boxShadow: "0px 2px 10px rgba(0, 0, 0, 0.32)" },
    raised: { boxShadow: "0px 1px 4px rgba(0, 0, 0, 0.45)" },
    floating: { boxShadow: "0px 4px 14px rgba(0, 0, 0, 0.5)" },
    bottomBar: { boxShadow: "0px -3px 14px rgba(0, 0, 0, 0.45)" },
    hero: { boxShadow: "0px 14px 30px rgba(0, 0, 0, 0.55)" },
  },
} as const;

/**
 * Colours drawn over a photo. The photo looks the same in both schemes, so
 * these do too.
 */
export const ON_PHOTO = {
  text: "#FFFFFF",
  textSoft: "rgba(255, 255, 255, 0.82)",
  /** Pills and buttons floating on a photo. */
  glass: "rgba(0, 0, 0, 0.32)",
  /** Darkens a photo's lower part so text on it stays readable. */
  scrim: "linear-gradient(to bottom, rgba(0, 0, 0, 0) 40%, rgba(0, 0, 0, 0.68) 100%)",
} as const;

/** Behind a sheet or dialog: dark mode needs more to set the sheet apart. */
const BACKDROP = { light: "rgba(0, 0, 0, 0.4)", dark: "rgba(0, 0, 0, 0.6)" } as const;

function navigationTheme(scheme: ColorSchemeName): Theme {
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  const colors = COLORS[scheme];
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.backgroundWarm,
      card: colors.card,
      text: colors.textPrimary,
      border: colors.border,
      notification: colors.error,
    },
  };
}

/** Screens show this behind them, so a push or a keyboard never flashes white. */
const NAVIGATION_THEMES: Record<ColorSchemeName, Theme> = {
  light: navigationTheme("light"),
  dark: navigationTheme("dark"),
};

export function useTheme() {
  const { colorScheme } = useColorScheme();
  const scheme: ColorSchemeName = colorScheme === "dark" ? "dark" : "light";
  return {
    scheme,
    isDark: scheme === "dark",
    colors: COLORS[scheme],
    shadows: SHADOWS[scheme],
    backdrop: BACKDROP[scheme],
    navigationTheme: NAVIGATION_THEMES[scheme],
  };
}

/** For values set outside React, e.g. the root view's background. */
export function getThemeColors(scheme: ColorSchemeName): ThemeColors {
  return COLORS[scheme];
}

/** "#af674d" -> [175, 103, 77], e.g. for a colour animated in a worklet. */
export function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** A token at partial opacity: withAlpha(colors.primary, 0.12). */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
