/**
 * Display preferences kept in this browser: colour theme, whether the menu is collapsed, and its width.
 * They live in cookies (not localStorage) so the server can render the page already arranged the way the
 * person left it, without a flash on load. They are not personal data and never leave this console.
 */
import { CONSOLE_THEME_COOKIE, type ConsoleTheme } from "./console-theme";

export const SIDEBAR_COOKIE = "mds-console-sidebar";
export const SIDEBAR_WIDTH_COOKIE = "mds-console-sidebar-w";
export const SIDEBAR = { min: 224, max: 440, initial: 272, collapsed: 68 } as const;

export function parseSidebarWidth(value: string | undefined | null): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= SIDEBAR.min && n <= SIDEBAR.max ? Math.round(n) : SIDEBAR.initial;
}

export const parseCollapsed = (value: string | undefined | null) => value === "collapsed";

const YEAR = 60 * 60 * 24 * 365;

function setCookie(name: string, value: string) {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${YEAR}; SameSite=Lax`;
  } catch {
    /* cookies unavailable: the choice lasts for this page only */
  }
}

const root = () => document.documentElement;

export function applyTheme(theme: ConsoleTheme) {
  root().dataset.theme = theme;
  setCookie(CONSOLE_THEME_COOKIE, theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", getComputedStyle(root()).getPropertyValue("--mds-color-background"));
}

export function currentTheme(): ConsoleTheme {
  return root().dataset.theme === "light" ? "light" : "dark";
}

export function applyCollapsed(collapsed: boolean) {
  root().dataset.sidebar = collapsed ? "collapsed" : "expanded";
  setCookie(SIDEBAR_COOKIE, collapsed ? "collapsed" : "expanded");
}

export function applySidebarWidth(width: number) {
  root().style.setProperty("--sidebar-w", `${width}px`);
  setCookie(SIDEBAR_WIDTH_COOKIE, String(width));
}
