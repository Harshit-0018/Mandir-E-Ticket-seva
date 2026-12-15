import { colors, type ColorTokens } from "@mds/design-tokens";

/**
 * Console colour themes (ADR-057). The console is a working tool used for long shifts, so it has its own
 * palettes on top of the shared design tokens: a warm charcoal dark theme (the default) and a warm ivory
 * light theme. Both keep the terracotta/salmon accent and the Heritage semantic colours (provenance,
 * crowd levels, alerts), which come from the shared tokens. The person's choice is kept in a cookie so the
 * server renders the right theme on the first paint.
 */
export const CONSOLE_THEME_COOKIE = "mds-console-theme";
export const CONSOLE_THEMES = ["dark", "light"] as const;
export type ConsoleTheme = (typeof CONSOLE_THEMES)[number];

export function parseConsoleTheme(value: string | undefined | null): ConsoleTheme {
  return value === "light" ? "light" : "dark";
}

/** Shared tokens plus the console's own sidebar colour. */
export type ConsolePalette = ColorTokens & { sidebar: string };

export const consolePalettes: Record<ConsoleTheme, ConsolePalette> = {
  dark: {
    ...colors.dark,
    background: "#151311",
    sidebar: "#1D1A17",
    surface: "#25211D",
    surfaceMuted: "#2E2924",
    border: "#3D362F",
    text: "#F5EEE6",
    textMuted: "#BFB3A5",
    primary: "#E5A595",
    primaryHover: "#EDB8AB",
    onPrimary: "#1E1712",
    accentSoft: "#33291F",
    focusRing: "#F3C9BD",
  },
  light: {
    ...colors.light,
    background: "#F6F1E9",
    sidebar: "#EEE6D9",
    surface: "#FFFDF9",
    surfaceMuted: "#F2EBE0",
    border: "#E0D4C3",
    text: "#231C17",
    textMuted: "#5C4F45",
    primary: "#9C3D2D",
    primaryHover: "#7F3022",
    onPrimary: "#FFFFFF",
    accentSoft: "#F6E7D3",
    focusRing: "#2F4A68",
  },
};

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

function vars(p: ConsolePalette): string {
  return Object.entries(p)
    .map(([k, v]) => `--mds-color-${kebab(k)}:${v};`)
    .join("");
}

/**
 * CSS for both themes. The selectors are more specific than the shared tokens' (`:root`, `[data-theme]`
 * and the `prefers-color-scheme` fallback), so the console palettes always win.
 */
export function consoleThemeCss(): string {
  return [
    `:root:root,:root:root[data-theme="dark"]{${vars(consolePalettes.dark)}color-scheme:dark;}`,
    `:root:root[data-theme="light"]{${vars(consolePalettes.light)}color-scheme:light;}`,
  ].join("\n");
}
