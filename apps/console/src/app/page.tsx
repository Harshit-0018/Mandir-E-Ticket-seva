"use client";

import { platformRolesAllow } from "@mds/contracts";
import { Badge, Card, EmptyState, PageHeader } from "@mds/ui-web";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AppShell } from "@/components/app-shell";
import { InstallApp } from "@/components/install-app";
import { t } from "@/lib/i18n";
import { roleHome } from "@/lib/role-home";
import { useSession } from "@/lib/session";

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
        actions={<InstallApp showIosHint />}
      />

      <section aria-labelledby="ws" className="flex flex-col gap-3">
        <h2 id="ws" className="text-lg font-semibold">
          {t("home.workspaces")}
        </h2>
        {me.memberships.length === 0 ? (
          <EmptyState>{t("home.noWorkspaces")}</EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {me.memberships.map((m) => (
              <li key={m.templeId}>
                <Card className="flex h-full flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-semibold">{m.templeName}</h3>
                    <p className="text-sm text-text-muted">{t(`role.${m.role}`)}</p>
                  </div>
                  <div>
                    <Badge tone={m.bookingMode === "DEMO" ? "warning" : "info"}>
                      {t(`bookingMode.${m.bookingMode}`)}
                    </Badge>
                  </div>
                  <Link
                    href={roleHome(m.role, m.templeId)}
                    className="mt-auto text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t("home.openWorkspace")} →
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isPlatform && (
        <Card className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t("home.platform")}</h2>
          <p className="text-sm text-text-muted">{t("home.platformDescription")}</p>
          <div className="flex flex-wrap gap-3 text-sm">
            {me.platformRoles.map((r) => (
              <Badge key={r} tone="info">
                {t(`role.${r}`)}
              </Badge>
            ))}
          </div>
          <Link
            href="/admin/temples"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("nav.temples")} →
          </Link>
        </Card>
      )}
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
