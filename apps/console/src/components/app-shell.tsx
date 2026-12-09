"use client";

import { platformRolesAllow, templeRoleAllows } from "@mds/contracts";
import { Alert, Button, cx, Spinner } from "@mds/ui-web";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { signOut } from "@/lib/auth";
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
        "rounded-md px-3 py-2 text-sm font-medium",
        active ? "bg-surface-muted text-text" : "text-text-muted hover:text-text",
      )}
    >
      {children}
    </Link>
  );
}

/** Authenticated console layout: header, temple switcher, section navigation. */
export function AppShell({ children }: { children: ReactNode }) {
  const me = useRequiredMe();
  const { state, refresh } = useSession();
  const router = useRouter();
  const params = useParams<{ templeId?: string }>();
  const templeId = params.templeId;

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

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex flex-col leading-tight">
            <span className="font-serif text-lg">{t("common.productName")}</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-info">
              {t("common.console")}
            </span>
          </Link>

          {me.memberships.length > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">{t("nav.switchTemple")}</span>
              <select
                className="min-h-10 rounded-md border border-border bg-surface px-2"
                value={current?.templeId ?? ""}
                onChange={(e) => e.target.value && router.push(`/temples/${e.target.value}/members`)}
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

          <nav aria-label="Sections" className="flex flex-wrap gap-1">
            <NavLink href="/">{t("nav.home")}</NavLink>
            {current && templeRoleAllows(current.role, "crowd.read") && (
              <NavLink href={`/temples/${current.templeId}/today`}>{t("nav.operations")}</NavLink>
            )}
            {current && templeRoleAllows(current.role, "crowd.read") && (
              <NavLink href={`/temples/${current.templeId}/crowd`}>{t("nav.crowd")}</NavLink>
            )}
            {current && (
              <NavLink href={`/temples/${current.templeId}/announcements`}>{t("nav.announcements")}</NavLink>
            )}
            {current && <NavLink href={`/temples/${current.templeId}/members`}>{t("nav.members")}</NavLink>}
            {current && templeRoleAllows(current.role, "content.edit") && (
              <NavLink href={`/temples/${current.templeId}/content`}>{t("nav.content")}</NavLink>
            )}
            {current && templeRoleAllows(current.role, "schedule.read") && (
              <NavLink href={`/temples/${current.templeId}/schedule`}>{t("nav.schedule")}</NavLink>
            )}
            {current && templeRoleAllows(current.role, "checkin.perform") && (
              <NavLink href={`/temples/${current.templeId}/scan`}>{t("nav.scan")}</NavLink>
            )}
            {current && templeRoleAllows(current.role, "bookings.read") && (
              <NavLink href={`/temples/${current.templeId}/bookings`}>{t("nav.bookings")}</NavLink>
            )}
            {current && templeRoleAllows(current.role, "reports.read") && (
              <NavLink href={`/temples/${current.templeId}/reports`}>{t("reports.nav")}</NavLink>
            )}
            {current && templeRoleAllows(current.role, "audit.read") && (
              <NavLink href={`/temples/${current.templeId}/audit`}>{t("nav.audit")}</NavLink>
            )}
            {isPlatform && <NavLink href="/admin/temples">{t("nav.temples")}</NavLink>}
            {platformRolesAllow(me.platformRoles, "platform.content.review") && (
              <NavLink href="/admin/reviews">{t("nav.reviews")}</NavLink>
            )}
            {platformRolesAllow(me.platformRoles, "platform.requests.manage") && (
              <NavLink href="/admin/temple-requests">{t("pilot.nav.requests")}</NavLink>
            )}
            {isPlatform && <NavLink href="/admin/audit">{t("audit.platformTitle")}</NavLink>}
            {platformRolesAllow(me.platformRoles, "platform.system.read") && (
              <NavLink href="/admin/system">{t("system.nav")}</NavLink>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-text-muted sm:inline">{me.email}</span>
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
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
