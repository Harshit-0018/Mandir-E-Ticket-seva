"use client";

import { useState, type ReactNode } from "react";
import { HeaderMenu, menuItemCls } from "@/components/header-menu";
import { useT } from "@/lib/i18n-client";
import { THEME_COOKIE, themeAttribute, type Theme } from "@/lib/theme";

const svg = (d: ReactNode) => (
  <svg
    aria-hidden="true"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
  >
    {d}
  </svg>
);

const ICONS: Record<Theme, ReactNode> = {
  light: svg(
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>,
  ),
  dark: svg(<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />),
  system: svg(
    <>
      <rect x="3" y="4.5" width="18" height="12" rx="1.5" />
      <path d="M8.5 20h7M12 16.5V20" />
    </>,
  ),
};

const OPTIONS = ["light", "dark", "system"] as const;

/** The chosen theme and a setter that applies it at once and remembers it for a year (cookie). */
function useTheme(initial: Theme) {
  const t = useT();
  const [theme, setTheme] = useState<Theme>(initial);
  const label: Record<Theme, string> = {
    light: t("web.themeLight"),
    dark: t("web.themeDark"),
    system: t("web.themeSystem"),
  };
  const choose = (next: Theme) => {
    setTheme(next);
    document.cookie = `${THEME_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    const attr = themeAttribute(next);
    if (attr) document.documentElement.dataset.theme = attr;
    else delete document.documentElement.dataset.theme;
  };
  return { t, theme, label, choose };
}

/** Header menu (tablet and desktop) to choose the colour theme: light, dark, or match the device. */
export function ThemeSwitch({ initial }: { initial: Theme }) {
  const { t, theme, label, choose } = useTheme(initial);
  return (
    <HeaderMenu label={`${t("web.theme")}: ${label[theme]}`} button={ICONS[theme]} round>
      <ul aria-label={t("web.theme")}>
        {OPTIONS.map((option) => (
          <li key={option}>
            <button
              type="button"
              aria-pressed={option === theme}
              onClick={() => choose(option)}
              className={`${menuItemCls} whitespace-nowrap ${option === theme ? "text-primary" : ""}`}
            >
              {ICONS[option]}
              <span className="flex-1">{label[option]}</span>
              {option === theme && <span aria-hidden="true">✓</span>}
            </button>
          </li>
        ))}
      </ul>
    </HeaderMenu>
  );
}

/** The same choice as three buttons, for the phone menu panel. */
export function ThemeOptions({ initial }: { initial: Theme }) {
  const { t, theme, label, choose } = useTheme(initial);
  return (
    <div role="group" aria-label={t("web.theme")} className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-text-muted">{t("web.theme")}</p>
      <div className="grid grid-cols-3 gap-2">
        {OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === theme}
            onClick={() => choose(option)}
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-md border border-border px-2 text-center text-sm font-medium text-text aria-pressed:border-primary aria-pressed:text-primary"
          >
            {ICONS[option]}
            {label[option]}
          </button>
        ))}
      </div>
    </div>
  );
}
