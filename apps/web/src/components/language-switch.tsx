"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { LOCALE_NAMES, LOCALE_SWITCH_LABEL, LOCALES } from "@mds/i18n";
import { useLocale, useT } from "@/lib/i18n-client";
import { localePath, splitLocale } from "@/lib/locale";

const cls =
  "inline-flex min-h-11 items-center rounded-lg px-2.5 font-medium text-on-brand-muted hover:bg-white/10 hover:text-on-brand focus-visible:outline-accent";

function Links({ query }: { query: string }) {
  const t = useT();
  const locale = useLocale();
  const { path } = splitLocale(usePathname());
  return (
    <ul aria-label={t("web.languages")} className="flex items-center">
      {LOCALES.filter((l) => l !== locale).map((target) => (
        <li key={target}>
          <Link
            href={localePath(target, path) + (query ? `?${query}` : "")}
            hrefLang={target}
            lang={target}
            aria-label={LOCALE_SWITCH_LABEL[target]}
            className={cls}
          >
            {LOCALE_NAMES[target]}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function WithQuery() {
  return <Links query={useSearchParams().toString()} />;
}

/** Opens the same page in each other language (English, हिन्दी, தமிழ்), keeping search filters. */
export function LanguageSwitch() {
  return (
    <Suspense fallback={<Links query="" />}>
      <WithQuery />
    </Suspense>
  );
}
