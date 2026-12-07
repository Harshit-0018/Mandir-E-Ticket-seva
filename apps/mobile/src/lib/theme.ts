import { colors, type ColorTokens } from "@mds/design-tokens";
import { Platform, StyleSheet, useColorScheme, type StyleProp, type TextStyle } from "react-native";

/** Semantic colours from the shared design tokens (ADR-025), following the phone's light/dark setting. */
export function useColors(): ColorTokens {
  return useColorScheme() === "dark" ? colors.dark : colors.light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Design v1 "Warm & vibrant": rounder shapes, matching the website. */
export const radius = { sm: 8, md: 14, lg: 20 } as const;
/** Minimum touch target (WCAG 2.5.8 and platform guidance). */
export const TOUCH = 48;

/**
 * Fonts (design v1): Baloo 2 for headings, Hind for text (Latin and Devanagari; Tamil falls back to the
 * phone's own Tamil font). Each weight is its own font file, so weights are chosen by family name —
 * Android ignores `fontWeight` for custom fonts.
 */
export const FONT_FILES = {
  body: { 400: "Hind_400Regular", 500: "Hind_500Medium", 600: "Hind_600SemiBold", 700: "Hind_700Bold" },
  display: { 600: "Baloo2_600SemiBold", 700: "Baloo2_700Bold", 800: "Baloo2_800ExtraBold" },
} as const;

let fontsReady = false;
/** Called once the font files have loaded; until then text uses the system font. */
export function markFontsReady() {
  fontsReady = true;
}

function weightOf(w: TextStyle["fontWeight"]): number {
  if (w === "bold") return 700;
  const n = Number(w);
  return Number.isFinite(n) && n > 0 ? n : 400;
}

/** Turns a text style's weight into the matching font file (body or display face). */
export function withFont(style: StyleProp<TextStyle>, face: "body" | "display" = "body"): TextStyle {
  const flat: TextStyle = { ...StyleSheet.flatten(style) };
  if (!fontsReady || flat.fontFamily) return flat;
  const w = weightOf(flat.fontWeight);
  let family: string;
  if (face === "display")
    family =
      w >= 800 ? FONT_FILES.display[800] : w >= 700 ? FONT_FILES.display[700] : FONT_FILES.display[600];
  else
    family =
      w >= 700
        ? FONT_FILES.body[700]
        : w >= 600
          ? FONT_FILES.body[600]
          : w >= 500
            ? FONT_FILES.body[500]
            : FONT_FILES.body[400];
  // On the web the browser picks the weight itself; elsewhere the family already carries it.
  return { ...flat, fontFamily: family, fontWeight: Platform.OS === "web" ? flat.fontWeight : undefined };
}

/** Soft warm shadow for cards (iOS/web) with elevation on Android. */
export const cardShadow = Platform.select({
  android: { elevation: 2 },
  default: {
    shadowColor: "#3A1408",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
});
