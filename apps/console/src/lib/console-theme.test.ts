import { contrastRatio } from "@mds/design-tokens";
import { describe, expect, it } from "vitest";
import { consolePalettes, consoleThemeCss, parseConsoleTheme } from "./console-theme";

const TEXT_AA = 4.5;
const UI_AA = 3;

describe.each(["dark", "light"] as const)("console %s theme", (name) => {
  const p = consolePalettes[name];
  const grounds = { background: p.background, sidebar: p.sidebar, surface: p.surface, muted: p.surfaceMuted };

  it.each(Object.entries(grounds))("text and muted text are readable on %s", (_, bg) => {
    expect(contrastRatio(p.text, bg)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(p.textMuted, bg)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(p.primary, bg)).toBeGreaterThanOrEqual(TEXT_AA);
  });

  it("button text is readable on the accent", () => {
    expect(contrastRatio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(TEXT_AA);
    expect(contrastRatio(p.onPrimary, p.primaryHover)).toBeGreaterThanOrEqual(TEXT_AA);
  });

  it("status colours stay readable as text on cards", () => {
    for (const c of [p.success, p.warning, p.danger, p.info])
      expect(contrastRatio(c, p.surface)).toBeGreaterThanOrEqual(TEXT_AA);
  });

  it("focus ring is visible on every surface", () => {
    for (const bg of Object.values(grounds))
      expect(contrastRatio(p.focusRing, bg)).toBeGreaterThanOrEqual(UI_AA);
  });

  it("sidebar, page and cards are distinct shades", () => {
    expect(new Set([p.background, p.sidebar, p.surface]).size).toBe(3);
  });
});

describe("theme choice", () => {
  it("defaults to dark and accepts only known themes", () => {
    expect(parseConsoleTheme(undefined)).toBe("dark");
    expect(parseConsoleTheme("light")).toBe("light");
    expect(parseConsoleTheme("<script>")).toBe("dark");
  });
  it("CSS defines both themes with the sidebar colour", () => {
    const css = consoleThemeCss();
    expect(css).toContain('[data-theme="light"]');
    expect(css.match(/--mds-color-sidebar:/g)).toHaveLength(2);
    expect(css).not.toMatch(/[<>]/);
  });
});
