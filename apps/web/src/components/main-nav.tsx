"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useLocalePath, useT } from "@/lib/i18n-client";
import { splitLocale } from "@/lib/locale";

const icon = (d: ReactNode) => (
  <svg
    aria-hidden="true"
    width="19"
    height="19"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
  >
    {d}
  </svg>
);

const ICONS = {
  temples: icon(<path d="M12 2v3M8 21V11l4-6 4 6v10M3 21h18M10 21v-4a2 2 0 0 1 4 0v4" />),
  festivals: icon(
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>,
  ),
  trip: icon(
    <>
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" />
    </>,
  ),
  bookings: icon(
    <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />,
  ),
};

/** Temples, Festivals and My bookings, with the current section marked. */
export function MainNav() {
  const t = useT();
  const lp = useLocalePath();
  const { path } = splitLocale(usePathname());
  const items = [
    { key: "temples", href: "/temples", label: t("web.navTemples") },
    { key: "festivals", href: "/festivals", label: t("web.navFestivals") },
    { key: "trip", href: "/trip-planner", label: t("trip.nav") },
    { key: "bookings", href: "/bookings", label: t("account.myBookings") },
  ] as const;
  return (
    <ul className="flex flex-wrap items-center gap-1">
      {items.map((it) => {
        const current = path === it.href || path.startsWith(`${it.href}/`);
        return (
          <li key={it.key}>
            <Link
              href={lp(it.href)}
              aria-current={current ? "page" : undefined}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 font-medium text-on-brand-muted hover:bg-white/10 hover:text-on-brand focus-visible:outline-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
            >
              {ICONS[it.key]}
              {it.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
