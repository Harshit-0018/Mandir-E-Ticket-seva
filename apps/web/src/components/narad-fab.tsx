"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocalePath, useT } from "@/lib/i18n-client";
import { splitLocale } from "@/lib/locale";
import { NaradIcon } from "./narad-icon";

/**
 * The round "Ask Narad ji" button, bottom-right on devotee pages outside the chat. On a temple page it
 * opens Narad ji with that temple chosen.
 */
export function NaradFab() {
  const t = useT();
  const lp = useLocalePath();
  const { path } = splitLocale(usePathname());
  if (
    path === "/passport" ||
    path === "/my-yatra" ||
    path === "/for-temples" ||
    path === "/narad" ||
    path.startsWith("/narad/")
  )
    return null;
  const temple = /^\/temples\/([^/]+)$/.exec(path)?.[1];
  return (
    <>
      <Link
        href={lp(temple ? `/narad?temple=${temple}` : "/narad")}
        aria-label={temple ? t("narad.fabTemple") : undefined}
        className="fixed right-4 bottom-4 z-40 inline-flex min-h-13 items-center gap-2 rounded-full border border-border bg-surface p-1.5 sm:pr-5 text-base font-semibold text-text shadow-lift transition-colors hover:border-primary/60 sm:right-6 sm:bottom-6 print:hidden"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-primary text-on-primary">
          <NaradIcon className="size-7" />
        </span>
        <span className="sr-only sm:not-sr-only">{t("narad.fab")}</span>
      </Link>
    </>
  );
}
