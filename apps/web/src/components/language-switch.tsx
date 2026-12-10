"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { LOCALE_NAMES, LOCALE_SWITCH_LABEL, LOCALES } from "@mds/i18n";
import { HeaderMenu, menuItemCls } from "@/components/header-menu";
import { useLocale, useT } from "@/lib/i18n-client";
import { localePath, splitLocale } from "@/lib/locale";

function GlobeIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z" />
    </svg>
  );
}

function Menu({ query }: { query: string }) {
  const t = useT();
  const locale = useLocale();
  const { path } = splitLocale(usePathname());
  return (
    <HeaderMenu
      label={`${t("web.languages")}: ${LOCALE_NAMES[locale]}`}
      button={
        <>
          <GlobeIcon />
          <span lang={locale} className="hidden sm:inline">
            {LOCALE_NAMES[locale]}
          </span>
        </>
      }
    >
      <ul aria-label={t("web.languages")}>
        {LOCALES.map((target) =>
          target === locale ? (
            <li key={target}>
              <span aria-current="true" lang={target} className={`${menuItemCls} text-primary`}>
                <span aria-hidden="true">✓</span>
                {LOCALE_NAMES[target]}
              </span>
            </li>
          ) : (
            <li key={target}>
              <Link
                href={localePath(target, path) + (query ? `?${query}` : "")}
                hrefLang={target}
                lang={target}
                aria-label={LOCALE_SWITCH_LABEL[target]}
                className={menuItemCls}
              >
                <span aria-hidden="true" className="w-3" />
                {LOCALE_NAMES[target]}
              </Link>
            </li>
          ),
        )}
      </ul>
    </HeaderMenu>
  );
}

function WithQuery() {
  return <Menu query={useSearchParams().toString()} />;
}

/** Opens the same page in each other language (English, हिन्दी, தமிழ்), keeping search filters. */
export function LanguageSwitch() {
  return (
    <Suspense fallback={<Menu query="" />}>
      <WithQuery />
    </Suspense>
  );
}
