"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocalePath, useT } from "@/lib/i18n-client";
import { splitLocale } from "@/lib/locale";
import { NaradIcon } from "./narad-icon";

/**
 * The round "Ask Narad ji" button, bottom-right on every page except Narad ji's own. On a temple page it
 * opens Narad ji with that temple chosen.
 */
export function NaradFab() {
  const t = useT();
  const lp = useLocalePath();
  const { path } = splitLocale(usePathname());
  if (path === "/narad" || path.startsWith("/narad/")) return null;
  const temple = /^\/temples\/([^/]+)$/.exec(path)?.[1];
  return (
    <>
      {/* Room at the end of the page so the button never covers the last lines. */}
      <div aria-hidden="true" className="h-20 print:hidden" />
      <Link
        href={lp(temple ? `/narad?temple=${temple}` : "/narad")}
        aria-label={temple ? t("narad.fabTemple") : undefined}
        className="fixed right-4 bottom-4 z-40 inline-flex min-h-14 items-center gap-2 rounded-full bg-primary py-2 pr-5 pl-2 text-base font-semibold text-on-primary shadow-lift ring-4 ring-background transition-[filter] hover:brightness-95 sm:right-6 sm:bottom-6 print:hidden"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-brand text-accent">
          <NaradIcon className="size-7" />
        </span>
        {t("narad.fab")}
      </Link>
    </>
  );
}
