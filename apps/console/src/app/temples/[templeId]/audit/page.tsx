"use client";

import { PageHeader } from "@mds/ui-web";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { AppShell } from "@/components/app-shell";
import { AuditTable } from "@/components/audit-table";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";

export default function TempleAuditPage() {
  const { templeId } = useParams<{ templeId: string }>();
  const load = useCallback(
    (cursor?: string) =>
      api.GET("/v1/temples/{templeId}/audit", {
        params: { path: { templeId }, query: { limit: 50, ...(cursor ? { cursor } : {}) } },
      }),
    [templeId],
  );
  return (
    <AppShell>
      <PageHeader title={t("audit.title")} help={t("audit.subtitle")} helpLabel={t("console.howItWorks")} />
      <AuditTable load={load} />
    </AppShell>
  );
}
