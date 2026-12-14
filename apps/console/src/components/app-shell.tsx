"use client";

import { platformRolesAllow, templeRoleAllows } from "@mds/contracts";
import { Alert, Button, cx, Spinner } from "@mds/ui-web";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { InstallApp } from "@/components/install-app";
import { signOut } from "@/lib/auth";
import { roleHome } from "@/lib/role-home";
import { t } from "@/lib/i18n";
import { useRequiredMe, useSession } from "@/lib/session";

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx(
        "relative flex min-h-10 items-center rounded-md px-3 text-sm font-medium transition-colors",
        active
          ? "bg-surface text-primary before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
          : "text-text-muted hover:bg-surface hover:text-text",
      )}
    >
      {children}
    </Link>
  );
}

function NavGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="px-3 pb-1 text-[0.7rem] font-semibold tracking-[0.12em] text-text-muted uppercase">
        {title}
      </p>
      {children}
    </div>
  );
}

function Mark() {
  return (
    <svg
      aria-hidden="true"
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className="shrink-0 text-primary"
    >
      <path d="M16 3v3.5M10.5 28V15.5L16 7l5.5 8.5V28M5 28h22M13.5 28v-4.5a2.5 2.5 0 0 1 5 0V28" />
      <path d="M8 28v-6l2.5-3M24 28v-6l-2.5-3" />
    </svg>
  );
}

/** Authenticated console layout: header, temple switcher, section navigation. */
export function AppShell({ children }: { children: ReactNode }) {
  const me = useRequiredMe();
  const { state, refresh } = useSession();
  const router = useRouter();
  const params = useParams<{ templeId?: string }>();
  const templeId = params.templeId;
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  // A new page closes the small-screen menu (state adjusted during render, as React recommends).
  if (menuOpen && openedAt !== pathname) setMenuOpen(false);

  if (state.status === "error") {
    return (
      <main className="mx-auto max-w-xl p-6">
        <Alert tone="error">
          {t("common.networkError")}{" "}
          <button className="underline" onClick={() => void refresh()}>
            {t("common.retry")}
          </button>
        </Alert>
      </main>
    );
  }
  if (!me) {
    return (
      <main className="flex min-h-dvh items-center justify-center text-text-muted">
        <Spinner label={t("common.loading")} />
      </main>
    );
  }

  const current = me.memberships.find((m) => m.templeId === templeId);
  const isPlatform = platformRolesAllow(me.platformRoles, "platform.temples.read");

  // Each role sees only the sections it can use, grouped by what staff do: today's work, managing the
  // temple, and records. A gate volunteer sees just Today, Crowd and Scan passes.
  const can = (p: Parameters<typeof templeRoleAllows>[1]) => !!current && templeRoleAllows(current.role, p);
  const base = current ? `/temples/${current.templeId}` : "";
  const todayLinks = current && (
    <>
      {can("crowd.read") && <NavLink href={`${base}/today`}>{t("nav.operations")}</NavLink>}
      {can("checkin.perform") && <NavLink href={`${base}/scan`}>{t("nav.scan")}</NavLink>}
      {can("crowd.read") && <NavLink href={`${base}/crowd`}>{t("nav.crowd")}</NavLink>}
    </>
  );
  // Gate staff work from the scanner; the booking and schedule lists are for the office.
  const office = !!current && current.role !== "gate_staff";
  const manageLinks = current &&
    ((office && (can("bookings.read") || can("schedule.read"))) ||
      can("content.edit") ||
      can("members.read")) && (
      <>
        {office && can("bookings.read") && <NavLink href={`${base}/bookings`}>{t("nav.bookings")}</NavLink>}
        {office && can("schedule.read") && <NavLink href={`${base}/schedule`}>{t("nav.schedule")}</NavLink>}
        {can("announcements.manage") && (
          <NavLink href={`${base}/announcements`}>{t("nav.announcements")}</NavLink>
        )}
        {can("content.edit") && <NavLink href={`${base}/content`}>{t("nav.content")}</NavLink>}
        {can("members.read") && <NavLink href={`${base}/members`}>{t("nav.members")}</NavLink>}
      </>
    );
  const recordLinks = current && (can("reports.read") || can("audit.read")) && (
    <>
      {can("reports.read") && <NavLink href={`${base}/reports`}>{t("reports.nav")}</NavLink>}
      {can("audit.read") && <NavLink href={`${base}/audit`}>{t("nav.audit")}</NavLink>}
    </>
  );
  const platformLinks = isPlatform && (
    <>
      <NavLink href="/admin/temples">{t("nav.temples")}</NavLink>
      {platformRolesAllow(me.platformRoles, "platform.content.review") && (
        <NavLink href="/admin/reviews">{t("nav.reviews")}</NavLink>
      )}
      {platformRolesAllow(me.platformRoles, "platform.requests.manage") && (
        <NavLink href="/admin/temple-requests">{t("pilot.nav.requests")}</NavLink>
      )}
      <NavLink href="/admin/audit">{t("audit.platformTitle")}</NavLink>
      {platformRolesAllow(me.platformRoles, "platform.system.read") && (
        <NavLink href="/admin/system">{t("system.nav")}</NavLink>
      )}
    </>
  );

  const signOutButton = (
    <Button
      variant="secondary"
      size="sm"
      onClick={async () => {
        await signOut();
        await refresh();
        router.replace("/sign-in");
      }}
    >
      {t("common.signOut")}
    </Button>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      {/* Small screens: a bar with the name and a menu button. */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-background px-4 py-3 lg:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <Mark />
          <span className="flex flex-col leading-tight">
            <span className="font-serif text-lg whitespace-nowrap">{t("common.productName")}</span>
            <span className="text-[0.7rem] font-semibold tracking-[0.12em] text-text-muted uppercase">
              {t("common.console")}
            </span>
          </span>
        </Link>
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="console-nav"
          onClick={() => {
            setOpenedAt(pathname);
            setMenuOpen((o) => !o);
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold hover:border-text/40"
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
            {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
          {t("nav.menu")}
        </button>
      </header>

      {/* Sidebar on large screens; the same panel opens from the menu button on small ones. */}
      <div className="lg:border-r lg:border-border lg:bg-surface-muted">
        <aside
          id="console-nav"
          className={cx(
            "flex-col gap-6 border-border bg-surface-muted px-3 py-5 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto",
            menuOpen ? "flex border-b" : "hidden",
          )}
        >
          <Link href="/" className="hidden items-center gap-2.5 px-3 lg:flex">
            <Mark />
            <span className="flex flex-col leading-tight">
              <span className="font-serif text-lg whitespace-nowrap">{t("common.productName")}</span>
              <span className="text-[0.7rem] font-semibold tracking-[0.12em] text-text-muted uppercase">
                {t("common.console")}
              </span>
            </span>
          </Link>

          {me.memberships.length > 0 && (
            <label className="flex flex-col gap-1.5 px-3 text-sm">
              <span className="text-[0.7rem] font-semibold tracking-[0.12em] text-text-muted uppercase">
                {t("nav.switchTemple")}
              </span>
              <select
                className="min-h-11 w-full rounded-md border border-border bg-surface px-2 text-sm font-medium"
                value={current?.templeId ?? ""}
                onChange={(e) => {
                  const m = me.memberships.find((x) => x.templeId === e.target.value);
                  if (m) router.push(roleHome(m.role, m.templeId));
                }}
              >
                <option value="">{t("nav.switchTemple")}</option>
                {me.memberships.map((m) => (
                  <option key={m.templeId} value={m.templeId}>
                    {m.templeName}
                  </option>
                ))}
              </select>
            </label>
          )}

          <nav aria-label="Sections" className="flex flex-col gap-5">
            <div className="flex flex-col gap-0.5">
              <NavLink href="/">{t("nav.home")}</NavLink>
            </div>
            {current && (
              <div className="flex flex-col gap-4">
                <div className="px-3">
                  <p className="font-semibold">{current.templeName}</p>
                  <p className="text-xs text-text-muted">
                    {t("nav.yourRole", { role: t(`role.${current.role}`) })}
                  </p>
                </div>
                {todayLinks && <NavGroup title={t("nav.groupToday")}>{todayLinks}</NavGroup>}
                {manageLinks && <NavGroup title={t("nav.groupManage")}>{manageLinks}</NavGroup>}
                {recordLinks && <NavGroup title={t("nav.groupInsights")}>{recordLinks}</NavGroup>}
              </div>
            )}
            {platformLinks && <NavGroup title={t("nav.platform")}>{platformLinks}</NavGroup>}
          </nav>

          <div className="mt-auto flex flex-col gap-3 border-t border-border px-3 pt-4 text-sm">
            <InstallApp />
            <span className="truncate text-text-muted" title={me.email}>
              {me.email}
            </span>
            <div>{signOutButton}</div>
          </div>
        </aside>
      </div>

      <main className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
        {children}
      </main>
    </div>
  );
}
