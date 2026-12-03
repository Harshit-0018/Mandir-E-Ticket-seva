"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useLocale, useT } from "@/lib/i18n-client";
import { localePath, splitLocale } from "@/lib/locale";

const cls = "inline-flex min-h-11 items-center rounded-md px-3 font-medium text-text hover:bg-surface-muted";

function SwitchLink({ query }: { query: string }) {
  const t = useT();
  const locale = useLocale();
  const target = locale === "en" ? "hi" : "en";
  const { path } = splitLocale(usePathname());
  const href = localePath(target, path) + (query ? `?${query}` : "");
  return (
    <Link
      href={href}
      hrefLang={target}
      lang={target}
      aria-label={t("web.switchLanguageLabel")}
      className={cls}
    >
      {t("web.switchLanguage")}
    </Link>
  );
}

function SwitchWithQuery() {
  return <SwitchLink query={useSearchParams().toString()} />;
}

/** Opens the same page in the other language (English ⇄ Hindi), keeping search filters. */
export function LanguageSwitch() {
  return (
    <Suspense fallback={<SwitchLink query="" />}>
      <SwitchWithQuery />
    </Suspense>
  );
}
