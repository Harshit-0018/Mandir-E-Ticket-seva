"use client";

import { type BookingMode, platformRolesAllow, type TempleTenant } from "@mds/contracts";
import { cx, EmptyState, PageHeader } from "@mds/ui-web";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { InstallApp } from "@/components/install-app";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";
import { roleHome } from "@/lib/role-home";
import { useSession } from "@/lib/session";
import { systemHealthy } from "@/lib/system-health";

/** How a temple's bookings work, said plainly: a demonstration is never shown as a live partner. */
function ModeBadge({ mode }: { mode: BookingMode }) {
  const demo = mode === "DEMO";
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        demo ? "border-warning/50 text-warning" : "border-success/50 text-success",
      )}
    >
      <span aria-hidden="true" className={cx("size-1.5 rounded-full", demo ? "bg-warning" : "bg-success")} />
      {t(`bookingMode.${mode}`)}
    </span>
  );
}

function Metric({
  label,
  value,
  href,
  note,
  tone,
}: {
  label: string;
  value: ReactNode;
  href: string;
  note?: string;
  tone?: "ok" | "attention";
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-primary/50"
    >
      <span className="text-sm font-medium text-text-muted">{label}</span>
      <span
        className={cx(
          "font-semibold tabular-nums",
          typeof value === "string" ? "text-xl leading-9" : "text-2xl",
          tone === "ok" && "text-success",
          tone === "attention" && "text-warning",
        )}
      >
        {value}
      </span>
      {note && <span className="text-xs text-text-muted">{note}</span>}
      <span className="mt-auto pt-1 text-xs font-semibold text-primary opacity-80 group-hover:opacity-100">
        {t("home.view")} →
      </span>
    </Link>
  );
}

type Overview = {
  temples: TempleTenant[] | null;
  requests: number | null;
  reviews: number | null;
  healthy: boolean | null;
};

/**
 * A few platform figures for platform staff only. Each one is fetched only when the person's platform role
 * may see it (the API checks again); a figure that could not be loaded shows a dash, never a guess.
 */
function PlatformOverview({ roles }: { roles: string[] }) {
  const can = (p: Parameters<typeof platformRolesAllow>[1]) =>
    platformRolesAllow(roles as Parameters<typeof platformRolesAllow>[0], p);
  const [o, setO] = useState<Overview>({ temples: null, requests: null, reviews: null, healthy: null });
  const canRequests = can("platform.requests.manage");
  const canReviews = can("platform.content.review");
  const canSystem = can("platform.system.read");

  useEffect(() => {
    void api
      .GET("/v1/admin/temples")
      .then(({ data }) => data && setO((x) => ({ ...x, temples: data.items })));
    if (canRequests)
      void api
        .GET("/v1/admin/temple-requests", { params: { query: { status: "NEW" } } })
        .then(({ data }) => data && setO((x) => ({ ...x, requests: data.items.length })));
    if (canReviews)
      void api
        .GET("/v1/admin/content/reviews")
        .then(({ data }) => data && setO((x) => ({ ...x, reviews: data.items.length })));
    if (canSystem)
      void api
        .GET("/v1/admin/system")
        .then(({ data }) => data && setO((x) => ({ ...x, healthy: systemHealthy(data) })));
  }, [canRequests, canReviews, canSystem]);

  const dash = <span className="text-text-muted">—</span>;
  const active = o.temples?.filter((x) => x.status === "ACTIVE") ?? null;
  const demo = active?.filter((x) => x.bookingMode === "DEMO").length;
  const partners = active?.filter((x) => x.bookingMode === "NATIVE").length ?? 0;
  const listed = (active?.length ?? 0) - (demo ?? 0) - partners;
  return (
    <section aria-labelledby="platform-overview" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="platform-overview" className="text-xl font-semibold">
          {t("home.platform")}
        </h2>
        <p className="text-sm text-text-muted">{t("home.platformDescription")}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label={t("home.m.temples")}
          value={active ? active.length : dash}
          href="/admin/temples"
          note={active ? t("home.m.templesNote", { partners, demo: demo ?? 0, listed }) : undefined}
        />
        {canRequests && (
          <Metric
            label={t("home.m.requests")}
            value={o.requests ?? dash}
            href="/admin/temple-requests"
            tone={o.requests ? "attention" : undefined}
          />
        )}
        {canReviews && (
          <Metric
            label={t("home.m.reviews")}
            value={o.reviews ?? dash}
            href="/admin/reviews"
            tone={o.reviews ? "attention" : undefined}
          />
        )}
        {canSystem && (
          <Metric
            label={t("system.nav")}
            value={o.healthy === null ? dash : o.healthy ? t("home.m.ok") : t("home.m.attention")}
            href="/admin/system"
            tone={o.healthy === null ? undefined : o.healthy ? "ok" : "attention"}
          />
        )}
      </div>
    </section>
  );
}

function Home() {
  const { state } = useSession();
  const router = useRouter();
  const me0 = state.status === "ready" ? state.me : null;

  // Opened from the home-screen icon: someone who works at one temple goes straight to their start page.
  useEffect(() => {
    if (!me0 || !window.location.search.includes("app=1")) return;
    const only = me0.memberships.length === 1 ? me0.memberships[0] : undefined;
    if (only && !platformRolesAllow(me0.platformRoles, "platform.temples.read"))
      router.replace(roleHome(only.role, only.templeId));
  }, [me0, router]);

  if (state.status !== "ready") return null;
  const me = state.me;
  const isPlatform = platformRolesAllow(me.platformRoles, "platform.temples.read");

  return (
    <>
      <PageHeader
        title={t("home.greeting", { name: me.name ? `, ${me.name}` : "" })}
        subtitle={me.memberships.length > 0 ? t("home.subtitle") : undefined}
        actions={<InstallApp showIosHint />}
      />

      {isPlatform && <PlatformOverview roles={me.platformRoles} />}

      <section aria-labelledby="ws" className="flex flex-col gap-3">
        <h2 id="ws" className="text-xl font-semibold">
          {t("home.workspaces")}
        </h2>
        {me.memberships.length === 0 ? (
          <EmptyState>{t("home.noWorkspaces")}</EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {me.memberships.map((m) => (
              <li key={m.templeId}>
                <Link
                  href={roleHome(m.role, m.templeId)}
                  className="group flex h-full flex-col gap-4 rounded-lg border border-border bg-surface p-5 transition-colors hover:border-primary/50"
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/12 font-serif text-xl font-semibold text-primary"
                    >
                      {m.templeName.charAt(0)}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-serif text-lg leading-snug font-semibold">{m.templeName}</span>
                      <span className="text-sm text-text-muted">{t(`role.${m.role}`)}</span>
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <ModeBadge mode={m.bookingMode} />
                    {m.bookingMode === "DEMO" && (
                      <p className="text-xs text-text-muted">{t("home.demoNote")}</p>
                    )}
                  </div>
                  <span className="mt-auto text-sm font-semibold text-primary">
                    {t("home.openWorkspace")} <span aria-hidden="true">→</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <AppShell>
      <Home />
    </AppShell>
  );
}
