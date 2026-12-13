import { colors, type ColorTokens } from "@mds/design-tokens";
import { Platform, StyleSheet, useColorScheme, type StyleProp, type TextStyle } from "react-native";

/** Semantic colours from the shared design tokens (ADR-025), following the phone's light/dark setting. */
export function useColors(): ColorTokens {
  return useColorScheme() === "dark" ? colors.dark : colors.light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Design v2 "Heritage": small, crafted corners, matching the website (4–12 px). */
export const radius = { sm: 4, md: 8, lg: 12 } as const;
/** Minimum touch target (WCAG 2.5.8 and platform guidance). */
export const TOUCH = 48;

/**
 * Fonts (design v2): Newsreader for headings with Noto Serif Devanagari / Noto Serif Tamil for Hindi and
 * Tamil; DM Sans for text, Hind for Hindi text (Tamil text uses the phone's own Tamil font). Each weight is
 * its own font file, so weights are chosen by family name — Android ignores `fontWeight` for custom fonts,
 * and does not mix two custom families in one string, so the family follows the app's language.
 */
export const FONT_FILES = {
  body: {
    400: "DMSans_400Regular",
    500: "DMSans_500Medium",
    600: "DMSans_600SemiBold",
    700: "DMSans_700Bold",
  },
  bodyHi: { 400: "Hind_400Regular", 500: "Hind_500Medium", 600: "Hind_600SemiBold", 700: "Hind_700Bold" },
  display: { 500: "Newsreader_500Medium", 600: "Newsreader_600SemiBold", 700: "Newsreader_700Bold" },
  displayHi: {
    500: "NotoSerifDevanagari_500Medium",
    600: "NotoSerifDevanagari_600SemiBold",
    700: "NotoSerifDevanagari_700Bold",
  },
  displayTa: {
    500: "NotoSerifTamil_500Medium",
    600: "NotoSerifTamil_600SemiBold",
    700: "NotoSerifTamil_700Bold",
  },
} as const;

let fontsReady = false;
let fontLocale: "en" | "hi" | "ta" | "te" = "en";
/** Called once the font files have loaded; until then text uses the system font. */
export function markFontsReady() {
  fontsReady = true;
}
/** The app's language decides which script's font files are used (set by the i18n provider). */
export function setFontLocale(locale: "en" | "hi" | "ta" | "te") {
  fontLocale = locale;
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
  // Telugu: no bundled Telugu faces, so the phone's own Telugu font draws headings and text.
  if (fontLocale === "te") return { ...flat };
  if (face === "display") {
    // Headings are bold (700), header bars semibold (600), large display lines medium.
    const set =
      fontLocale === "hi"
        ? FONT_FILES.displayHi
        : fontLocale === "ta"
          ? FONT_FILES.displayTa
          : FONT_FILES.display;
    family = w >= 700 ? set[700] : w >= 600 ? set[600] : set[500];
  } else {
    // Tamil text: DM Sans has no Tamil glyphs, so leave the family unset and let the phone's Tamil font draw it.
    if (fontLocale === "ta") return { ...flat };
    const set = fontLocale === "hi" ? FONT_FILES.bodyHi : FONT_FILES.body;
    family = w >= 700 ? set[700] : w >= 600 ? set[600] : w >= 500 ? set[500] : set[400];
  }
  // On the web the browser picks the weight itself; elsewhere the family already carries it.
  return { ...flat, fontFamily: family, fontWeight: Platform.OS === "web" ? flat.fontWeight : undefined };
}

/** Quiet shadow for cards (iOS/web) with minimal elevation on Android; borders do most of the work. */
export const cardShadow = Platform.select({
  android: { elevation: 1 },
  default: {
    shadowColor: "#2B1D17",
    shadowOpacity: 0.06,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
});
