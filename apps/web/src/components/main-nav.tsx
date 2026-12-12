"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocalePath, useT } from "@/lib/i18n-client";
import { splitLocale } from "@/lib/locale";

/** The five main sections, with the current one marked. */
export function useMainNavItems() {
  const t = useT();
  return [
    { key: "temples", href: "/temples", label: t("web.navTemples") },
    { key: "trip", href: "/trip-planner", label: t("trip.nav") },
    { key: "festivals", href: "/festivals", label: t("web.navFestivals") },
    { key: "narad", href: "/narad", label: t("web.navNaradShort") },
    { key: "bookings", href: "/bookings", label: t("account.myBookings") },
  ] as const;
}

function useIsCurrent() {
  const { path } = splitLocale(usePathname());
  return (href: string) => path === href || path.startsWith(`${href}/`);
}

/** Desktop: a quiet row of links; the current section has a terracotta underline. */
export function MainNav() {
  const lp = useLocalePath();
  const items = useMainNavItems();
  const isCurrent = useIsCurrent();
  return (
    <ul className="flex items-center gap-1 2xl:gap-3">
      {items.map((it) => (
        <li key={it.key}>
          <Link
            href={lp(it.href)}
            aria-current={isCurrent(it.href) ? "page" : undefined}
            className="relative inline-flex min-h-11 items-center px-3 text-[0.9375rem] xl:px-4 min-[1600px]:text-base font-medium text-text-muted transition-colors hover:text-text after:absolute after:inset-x-3 after:bottom-1.5 xl:after:inset-x-4 after:h-px after:bg-transparent hover:after:bg-border aria-[current=page]:text-primary aria-[current=page]:after:h-0.5 aria-[current=page]:after:bg-primary"
          >
            {it.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Phone and tablet: the same links as a stacked list inside the menu panel. */
export function MainNavList() {
  const lp = useLocalePath();
  const items = useMainNavItems();
  const isCurrent = useIsCurrent();
  return (
    <ul className="flex flex-col divide-y divide-border border-y border-border">
      {items.map((it) => (
        <li key={it.key}>
          <Link
            href={lp(it.href)}
            aria-current={isCurrent(it.href) ? "page" : undefined}
            className="flex min-h-14 items-center justify-between font-serif text-xl text-text aria-[current=page]:text-primary"
          >
            {it.label}
            <span aria-hidden="true" className="text-base text-text-muted">
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
