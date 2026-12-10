"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { MainNavList } from "@/components/main-nav";
import { ThemeOptions } from "@/components/theme-switch";
import type { Theme } from "@/lib/theme";
import { useLocalePath, useT } from "@/lib/i18n-client";

/**
 * Phone and tablet menu: a disclosure panel under the header with the main sections, "Plan a visit" and
 * "For temples". Closes on Escape, after navigating, and when the screen grows to the desktop layout.
 */
export function MobileMenu({ theme }: { theme: Theme }) {
  const t = useT();
  const lp = useLocalePath();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);

  // A new page closes the menu (state adjusted during render, as React recommends for derived resets).
  if (open && openedAt !== pathname) setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    const wide = window.matchMedia("(min-width: 1280px)");
    const onWide = () => wide.matches && setOpen(false);
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpenedAt(pathname);
          setOpen((o) => !o);
        }}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm font-semibold text-text hover:border-text/40 aria-expanded:border-text"
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        <span className="sr-only sm:not-sr-only">{t("web.menu")}</span>
      </button>
      <div
        id={id}
        hidden={!open}
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-b border-border bg-background shadow-lift"
      >
        {open && (
          <div className="container-page flex flex-col gap-6 py-6">
            <nav aria-label={t("web.mainNav")}>
              <MainNavList />
            </nav>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href={lp("/trip-planner")}
                className="inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-5 font-semibold text-on-primary hover:bg-primary-hover"
              >
                {t("web.navPlanVisit")}
              </Link>
              <Link
                href={lp("/for-temples")}
                className="inline-flex min-h-12 items-center justify-center rounded-md border border-border px-5 font-semibold text-text hover:border-text/40"
              >
                {t("forTemples.nav")}
              </Link>
            </div>
            <div className="sm:hidden">
              <ThemeOptions initial={theme} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
