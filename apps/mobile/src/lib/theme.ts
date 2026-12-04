import { colors, type ColorTokens } from "@mds/design-tokens";
import { useColorScheme } from "react-native";

/** Semantic colours from the shared design tokens (ADR-025), following the phone's light/dark setting. */
export function useColors(): ColorTokens {
  return useColorScheme() === "dark" ? colors.dark : colors.light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 6, md: 10, lg: 14 } as const;
/** Minimum touch target (WCAG 2.5.8 and platform guidance). */
export const TOUCH = 48;
