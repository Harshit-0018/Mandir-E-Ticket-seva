/**
 * Colour theme chosen by the visitor: light, dark, or the device's own setting ("system", the default).
 * Kept in a cookie so the server renders the right theme on the first paint (no flash of the wrong colours).
 */
export const THEME_COOKIE = "mds-theme";
export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

export function parseTheme(value: string | undefined | null): Theme {
  return THEMES.includes(value as Theme) ? (value as Theme) : "system";
}

/** The `data-theme` attribute for <html>: none for "system", so the CSS follows prefers-color-scheme. */
export function themeAttribute(theme: Theme): "light" | "dark" | undefined {
  return theme === "system" ? undefined : theme;
}
