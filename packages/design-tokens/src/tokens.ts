/**
 * Design tokens: single source of truth for web, console and mobile (ADR-025).
 * Version 2 — "Heritage" direction chosen by the founder (2026-12-10, Varanasi sunset reference): warm
 * peach-cream (sampled from the reference), ink text, terracotta actions, antique brass details, muted sage for positive states; Newsreader
 * headings (Noto Serif Devanagari / Noto Serif Tamil), DM Sans interface text (Hind / Noto Sans Tamil).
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
  primary: string; // deep maroon-terracotta: primary actions and links
  primaryHover: string;
  onPrimary: string;
  info: string; // deep indigo/teal for information
  onInfo: string;
  // Brand band (footer and other dark bands): deep earth brown with ivory text.
  brand: string;
  onBrand: string;
  onBrandMuted: string;
  // Antique brass: small fills only (rules, markers, numerals' backgrounds), never as text on light
  // surfaces. accentSoft is a parchment tint for quiet panels.
  accent: string;
  onAccent: string;
  accentSoft: string;
  // Muted sage for positive states (fill), with its own text colour.
  sage: string;
  onSage: string;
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
    background: "#F7EBDF",
    surface: "#FCF4EA",
    surfaceMuted: "#F2E3D2",
    border: "#E4D0BA",
    text: "#2A201B",
    textMuted: "#5C4A3F",
    primary: "#862D27",
    primaryHover: "#6E231E",
    onPrimary: "#FFFFFF",
    info: "#2F4A68",
    onInfo: "#FFFFFF",
    brand: "#2B1D17",
    onBrand: "#F7F4ED",
    onBrandMuted: "#D6CAB8",
    accent: "#B18A54",
    onAccent: "#252720",
    accentSoft: "#F8E3CA",
    sage: "#6D795E",
    onSage: "#FFFFFF",
    success: "#4E5A41",
    warning: "#7D5314",
    danger: "#9B2A20",
    focusRing: "#2F4A68",
    provObserved: "#4E5A41",
    provEstimated: "#34506E",
    provHistorical: "#5A4A7A",
    provForecast: "#1F5A5E",
    provSimulated: "#625C52",
    crowdLow: "#4E5A41",
    crowdModerate: "#735A12",
    crowdHigh: "#9A4A1C",
    crowdVeryHigh: "#8A2230",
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
    background: "#181614",
    surface: "#211E1B",
    surfaceMuted: "#2B2723",
    border: "#3E3831",
    text: "#F2EDE3",
    textMuted: "#C0B6A6",
    primary: "#E3A090",
    primaryHover: "#EDB6A8",
    onPrimary: "#1E1A16",
    info: "#A9BEDF",
    onInfo: "#181614",
    brand: "#100E0C",
    onBrand: "#F2EDE3",
    onBrandMuted: "#CDBFAB",
    accent: "#C9A46E",
    onAccent: "#1E1A16",
    accentSoft: "#342B20",
    sage: "#8C9A7B",
    onSage: "#181614",
    success: "#A9BA95",
    warning: "#E3BC6A",
    danger: "#F0948A",
    focusRing: "#A9BEDF",
    provObserved: "#A9BA95",
    provEstimated: "#A9BEDF",
    provHistorical: "#C6B6EC",
    provForecast: "#8FCFD2",
    provSimulated: "#C0B6A6",
    crowdLow: "#A9BA95",
    crowdModerate: "#E3BC6A",
    crowdHigh: "#EDA27A",
    crowdVeryHigh: "#F0948A",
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
    primary: "#6E2418",
    primaryHover: "#4F190F",
    onPrimary: "#FFFFFF",
    info: "#002A73",
    onInfo: "#FFFFFF",
    brand: "#000000",
    onBrand: "#FFFFFF",
    onBrandMuted: "#FFFFFF",
    accent: "#C89B55",
    onAccent: "#000000",
    accentSoft: "#F2F2F2",
    sage: "#3F4A33",
    onSage: "#FFFFFF",
    success: "#2E3A22",
    warning: "#5C3B00",
    danger: "#7A0000",
    focusRing: "#000000",
    provObserved: "#2E3A22",
    provEstimated: "#002A73",
    provHistorical: "#3B2470",
    provForecast: "#00434A",
    provSimulated: "#333333",
    crowdLow: "#2E3A22",
    crowdModerate: "#5C3B00",
    crowdHigh: "#7A2E00",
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
  // Latin glyphs come from DM Sans; Devanagari falls through to Hind, Tamil and Telugu to their Noto Sans faces.
  fontSans:
    '"DM Sans", Hind, "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans", "Noto Sans Devanagari", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif',
  // Editorial serif for headings; Devanagari and Tamil headings use the matching Noto Serif faces.
  fontSerif:
    'Newsreader, "Noto Serif Devanagari", "Noto Serif Tamil", "Noto Serif Telugu", "Noto Serif", Georgia, "Times New Roman", serif',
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

/** Small, crafted corners (4–12 px); `full` only for the search bar and avatars. */
export const radius = {
  sm: "0.25rem",
  md: "0.375rem",
  lg: "0.5rem",
  xl: "0.625rem",
  "2xl": "0.75rem",
  "3xl": "0.75rem",
  full: "9999px",
} as const;

/** Quiet, warm shadows: borders do most of the separating. */
export const shadow = {
  card: "0 1px 2px rgb(43 29 23 / 0.06)",
  lift: "0 10px 28px rgb(43 29 23 / 0.10)",
} as const;

export const motion = {
  fast: "150ms",
  base: "200ms",
  slow: "250ms",
  easing: "cubic-bezier(0.2, 0, 0, 1)",
} as const;

/** Minimum touch target (px) — DESIGN_SYSTEM §1. */
export const minTouchTarget = 48;
