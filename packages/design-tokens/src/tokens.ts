/**
 * Design tokens: single source of truth for web, console and mobile (ADR-025).
 * Version 1 — "Warm & vibrant" direction chosen by the founder (2026-12-07): deep temple brown, saffron,
 * cream; Baloo 2 headings, Hind body (Devanagari), Baloo Thambi 2 / Noto Sans Tamil for Tamil.
 * Colours are semantic. Components never reference raw hex values.
 */

export type ThemeName = "light" | "dark" | "contrast";

export interface ColorTokens {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string; // saffron-vermilion accent, used sparingly for primary actions
  onPrimary: string;
  info: string; // deep indigo/teal for information
  onInfo: string;
  // Brand bands (header, hero, footer): deep temple brown with cream text.
  brand: string;
  onBrand: string;
  onBrandMuted: string;
  // Saffron accent for highlights and secondary calls to action; accentSoft for tinted tiles.
  accent: string;
  onAccent: string;
  accentSoft: string;
  success: string;
  warning: string;
  danger: string;
  focusRing: string;
  // Provenance badges (ADR-017): always paired with icon + label, never colour alone.
  provObserved: string;
  provEstimated: string;
  provHistorical: string;
  provForecast: string;
  provSimulated: string;
  // Crowd levels: colour-blind-safe sequence, always labelled.
  crowdLow: string;
  crowdModerate: string;
  crowdHigh: string;
  crowdVeryHigh: string;
  // Crowd alert vigilance scale (R3): the Green / Yellow / Orange / Red warning colours used by India's
  // weather and disaster services. Solid fills with their own text colour; always shown with words.
  vigGreen: string;
  onVigGreen: string;
  vigYellow: string;
  onVigYellow: string;
  vigOrange: string;
  onVigOrange: string;
  vigRed: string;
  onVigRed: string;
}

export const colors: Record<ThemeName, ColorTokens> = {
  light: {
    background: "#FFF9F2",
    surface: "#FFFFFF",
    surfaceMuted: "#FFF1E2",
    border: "#F0DCC6",
    text: "#2B1608",
    textMuted: "#66452F",
    primary: "#B83D0B",
    onPrimary: "#FFFFFF",
    info: "#24407A",
    onInfo: "#FFFFFF",
    brand: "#3A1408",
    onBrand: "#FFF4E6",
    onBrandMuted: "#FFD9B0",
    accent: "#F29A2E",
    onAccent: "#3A1408",
    accentSoft: "#FFE7CC",
    success: "#1E6B3A",
    warning: "#8A5A00",
    danger: "#A3201F",
    focusRing: "#24407A",
    provObserved: "#1E6B3A",
    provEstimated: "#24407A",
    provHistorical: "#5B4A8C",
    provForecast: "#0F5F68",
    provSimulated: "#6B6257",
    crowdLow: "#1E6B3A",
    crowdModerate: "#7A5F00",
    crowdHigh: "#B4410F",
    crowdVeryHigh: "#8E1B2C",
    vigGreen: "#1E7B3F",
    onVigGreen: "#FFFFFF",
    vigYellow: "#F2C230",
    onVigYellow: "#1F1B16",
    vigOrange: "#E87722",
    onVigOrange: "#1F1B16",
    vigRed: "#B3261E",
    onVigRed: "#FFFFFF",
  },
  dark: {
    background: "#15120F",
    surface: "#1F1B17",
    surfaceMuted: "#2A251F",
    border: "#3D362E",
    text: "#F5EFE6",
    textMuted: "#C2B6A6",
    primary: "#F08A4B",
    onPrimary: "#1F1B16",
    info: "#9DB6F0",
    onInfo: "#15120F",
    brand: "#2A160C",
    onBrand: "#F5EFE6",
    onBrandMuted: "#E6C9A8",
    accent: "#F29A2E",
    onAccent: "#1F1B16",
    accentSoft: "#3A2616",
    success: "#7BC894",
    warning: "#E9B949",
    danger: "#F28B82",
    focusRing: "#9DB6F0",
    provObserved: "#7BC894",
    provEstimated: "#9DB6F0",
    provHistorical: "#C3B2F0",
    provForecast: "#7FD0D8",
    provSimulated: "#C2B6A6",
    crowdLow: "#7BC894",
    crowdModerate: "#E9B949",
    crowdHigh: "#F08A4B",
    crowdVeryHigh: "#F28B82",
    vigGreen: "#5CB87A",
    onVigGreen: "#15120F",
    vigYellow: "#F2C230",
    onVigYellow: "#15120F",
    vigOrange: "#F08A4B",
    onVigOrange: "#15120F",
    vigRed: "#EF6A62",
    onVigRed: "#15120F",
  },
  contrast: {
    background: "#FFFFFF",
    surface: "#FFFFFF",
    surfaceMuted: "#F2F2F2",
    border: "#000000",
    text: "#000000",
    textMuted: "#1A1A1A",
    primary: "#8A2E00",
    onPrimary: "#FFFFFF",
    info: "#002A73",
    onInfo: "#FFFFFF",
    brand: "#000000",
    onBrand: "#FFFFFF",
    onBrandMuted: "#FFFFFF",
    accent: "#FFB000",
    onAccent: "#000000",
    accentSoft: "#F2F2F2",
    success: "#004D1F",
    warning: "#5C3B00",
    danger: "#7A0000",
    focusRing: "#000000",
    provObserved: "#004D1F",
    provEstimated: "#002A73",
    provHistorical: "#3B2470",
    provForecast: "#00434A",
    provSimulated: "#333333",
    crowdLow: "#004D1F",
    crowdModerate: "#5C3B00",
    crowdHigh: "#8A2E00",
    crowdVeryHigh: "#6B0016",
    vigGreen: "#004D1F",
    onVigGreen: "#FFFFFF",
    vigYellow: "#FFD400",
    onVigYellow: "#000000",
    vigOrange: "#E06A00",
    onVigOrange: "#000000",
    vigRed: "#7A0000",
    onVigRed: "#FFFFFF",
  },
};

export const typography = {
  fontSans:
    'Hind, "Noto Sans Tamil", "Noto Sans", "Noto Sans Devanagari", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif',
  // Display face for headings (kept under the historical name fontSerif, which components use for headings).
  fontSerif: '"Baloo 2", "Baloo Thambi 2", Hind, "Noto Sans Devanagari", system-ui, sans-serif',
  // Base 17px for legibility (elderly users); scale ratio ~1.2.
  size: {
    xs: "0.8125rem",
    sm: "0.9375rem",
    base: "1.0625rem",
    lg: "1.25rem",
    xl: "1.5rem",
    "2xl": "1.875rem",
    "3xl": "2.25rem",
    "4xl": "3rem",
  },
  lineHeight: { tight: "1.2", normal: "1.55", relaxed: "1.75" },
} as const;

export const spacing = {
  0: "0",
  1: "0.25rem",
  2: "0.5rem",
  3: "0.75rem",
  4: "1rem",
  5: "1.25rem",
  6: "1.5rem",
  8: "2rem",
  10: "2.5rem",
  12: "3rem",
  16: "4rem",
  20: "5rem",
} as const;

export const radius = {
  sm: "0.5rem",
  md: "0.75rem",
  lg: "1.125rem",
  xl: "1.375rem",
  full: "9999px",
} as const;

export const motion = {
  fast: "150ms",
  base: "200ms",
  slow: "250ms",
  easing: "cubic-bezier(0.2, 0, 0, 1)",
} as const;

/** Minimum touch target (px) — DESIGN_SYSTEM §1. */
export const minTouchTarget = 48;
