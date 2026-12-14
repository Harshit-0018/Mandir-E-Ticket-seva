"use client";

import { PageHeader } from "@mds/ui-web";
import { useCallback } from "react";
import { AppShell } from "@/components/app-shell";
import { AuditTable } from "@/components/audit-table";
import { api } from "@/lib/api";
import { t } from "@/lib/i18n";

export default function PlatformAuditPage() {
  const load = useCallback(
    (cursor?: string) =>
      api.GET("/v1/admin/audit", { params: { query: { limit: 50, ...(cursor ? { cursor } : {}) } } }),
    [],
  );
  return (
    <AppShell>
      <PageHeader
        title={t("audit.platformTitle")}
        help={t("audit.subtitle")}
        helpLabel={t("console.howItWorks")}
      />
      <AuditTable load={load} />
    </AppShell>
  );
}
