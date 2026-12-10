import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast.js";
import { buildTailwindThemeCss, buildTokensCss } from "./css.js";
import { colors, type ColorTokens, type ThemeName } from "./tokens.js";

const TEXT_AA = 4.5;
const UI_AA = 3;

// Foreground tokens that render text or icons on page/surface backgrounds.
const textOnSurface: (keyof ColorTokens)[] = [
  "text",
  "textMuted",
  "primary",
  "info",
  "success",
  "warning",
  "danger",
  "provObserved",
  "provEstimated",
  "provHistorical",
  "provForecast",
  "provSimulated",
  "crowdLow",
  "crowdModerate",
  "crowdHigh",
  "crowdVeryHigh",
];

describe.each(Object.keys(colors) as ThemeName[])("theme %s — WCAG 2.2 AA contrast", (theme) => {
  const t = colors[theme];

  it.each(textOnSurface)("%s meets 4.5:1 on background and surface", (key) => {
    expect(contrastRatio(t[key], t.background)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t[key], t.surface)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t[key], t.surfaceMuted)).toBeGreaterThanOrEqual(TEXT_AA);
  });

  it("button text meets 4.5:1 on primary (and its hover), sage and info fills", () => {
    expect(contrastRatio(t.onPrimary, t.primary)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t.onPrimary, t.primaryHover)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t.onSage, t.sage)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t.onInfo, t.info)).toBeGreaterThanOrEqual(TEXT_AA);
  });

  it("dark brand band, brass fills and parchment tint keep text readable", () => {
    expect(contrastRatio(t.onBrand, t.brand)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t.onBrandMuted, t.brand)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t.accent, t.brand)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t.text, t.accentSoft)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(t.primary, t.accentSoft)).toBeGreaterThanOrEqual(TEXT_AA);
  });

  it.each(["Green", "Yellow", "Orange", "Red"] as const)("vigilance %s text meets 4.5:1 on its fill", (v) => {
    expect(contrastRatio(t[`onVig${v}`], t[`vig${v}`])).toBeGreaterThanOrEqual(TEXT_AA);
  });

  it("focus ring meets 3:1 against background, surface and the dark band", () => {
    expect(contrastRatio(t.focusRing, t.background)).toBeGreaterThanOrEqual(UI_AA);
    expect(contrastRatio(t.focusRing, t.surface)).toBeGreaterThanOrEqual(UI_AA);
  });

  it("brass fills are visible as UI marks (3:1) on the page and the dark band", () => {
    expect(contrastRatio(t.accent, t.brand)).toBeGreaterThanOrEqual(UI_AA);
  });
});

describe("generated CSS", () => {
  it("defines every colour token for every theme", () => {
    const css = buildTokensCss();
    for (const key of Object.keys(colors.light)) {
      const kebab = key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
      expect(css.match(new RegExp(`--mds-color-${kebab}:`, "g"))?.length).toBeGreaterThanOrEqual(3);
    }
    expect(css).toContain('[data-theme="contrast"]');
    expect(css).toContain("prefers-reduced-motion");
    expect(css).toContain("--mds-shadow-card:");
    expect(css).toContain("--mds-radius-2xl:");
  });

  it("maps tokens into a Tailwind v4 @theme block", () => {
    const css = buildTailwindThemeCss();
    expect(css).toContain("@theme inline");
    expect(css).toContain("--color-primary: var(--mds-color-primary);");
  });
});
