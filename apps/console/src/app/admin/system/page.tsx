"use client";

import type { SystemStatus } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Badge, Card, PageHeader, Spinner } from "@mds/ui-web";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function uptime(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

function Status() {
  const [data, setData] = useState<SystemStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: d, error: err } = await api.GET("/v1/admin/system");
    if (d) {
      setData(d as SystemStatus);
      setError(null);
    } else setError(problemMessage(err));
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 30_000);
    return () => clearInterval(id);
  }, [load]);

  if (!data) return error ? <Alert tone="error">{error}</Alert> : <Spinner label={t("common.loading")} />;

  const checks = Object.entries(data.checks) as [
    keyof SystemStatus["checks"],
    SystemStatus["checks"]["database"],
  ][];
  const healthy =
    checks.every(([, c]) => c.ok) && data.jobs.every((j) => j.status !== "LATE") && data.outbox.failed === 0;

  return (
    <div className="flex flex-col gap-6">
      {error && <Alert tone="error">{error}</Alert>}
      <Alert tone={healthy ? "success" : "error"}>
        {healthy ? t("system.overall.ok") : t("system.overall.problem")}
      </Alert>
      <p className="text-sm text-text-muted">
        {t("system.version", {
          version: data.version,
          environment: data.environment,
          uptime: uptime(data.uptimeSeconds),
        })}
        {" · "}
        {t("system.checkedAt", { time: clock.format(new Date(data.checkedAt)) })}
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <section aria-labelledby="checks-h" className="flex flex-col gap-3">
            <h2 id="checks-h" className="text-lg font-semibold">
              {t("system.checks")}
            </h2>
            <ul className="flex flex-col gap-2">
              {checks.map(([name, c]) => (
                <li key={name} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{t(`system.check.${name}` as MessageKey)}</span>
                  <span className="flex items-center gap-2 text-sm text-text-muted">
                    {c.ok && c.latencyMs !== null && t("system.latency", { ms: c.latencyMs })}
                    {c.detail && (c.ok ? name === "postgis" : true) ? ` · ${c.detail}` : ""}
                    <Badge tone={c.ok ? "success" : "warning"}>
                      {c.ok ? t("system.ok") : t("system.down")}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </Card>

        <Card>
          <section aria-labelledby="jobs-h" className="flex flex-col gap-3">
            <h2 id="jobs-h" className="text-lg font-semibold">
              {t("system.jobs")}
            </h2>
            <ul className="flex flex-col gap-2">
              {data.jobs.map((j) => (
                <li key={j.name} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {t(`system.job.${j.name}` as MessageKey)}{" "}
                    <span className="text-sm text-text-muted">
                      ({t("system.every", { minutes: Math.round(j.expectedEverySeconds / 60) })})
                    </span>
                  </span>
                  <span className="flex items-center gap-2 text-sm text-text-muted">
                    {j.lastRunAt && t("system.lastRun", { time: clock.format(new Date(j.lastRunAt)) })}
                    <Badge tone={j.status === "OK" ? "success" : j.status === "LATE" ? "warning" : "neutral"}>
                      {t(`system.jobStatus.${j.status}` as MessageKey)}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </Card>

        <Card>
          <section aria-labelledby="outbox-h" className="flex flex-col gap-2">
            <h2 id="outbox-h" className="text-lg font-semibold">
              {t("system.outbox")}
            </h2>
            <p>{t("system.outboxPending", { count: data.outbox.pending })}</p>
            <p className={data.outbox.failed ? "font-medium text-danger" : ""}>
              {t("system.outboxFailed", { count: data.outbox.failed })}
            </p>
            {data.outbox.oldestPendingSeconds !== null && (
              <p className="text-sm text-text-muted">
                {t("system.outboxOldest", { minutes: Math.round(data.outbox.oldestPendingSeconds / 60) })}
              </p>
            )}
            <h3 className="mt-2 font-semibold">{t("system.errors")}</h3>
            <p className={data.serverErrorsLast24h ? "font-medium text-danger" : ""}>
              {data.serverErrorsLast24h === null ? t("system.errorsUnknown") : data.serverErrorsLast24h}
            </p>
          </section>
        </Card>

        <Card>
          <section aria-labelledby="totals-h" className="flex flex-col gap-2">
            <h2 id="totals-h" className="text-lg font-semibold">
              {t("system.totals")}
            </h2>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
              {(
                [
                  ["temples", data.totals.publishedTemples],
                  ["accounts", data.totals.accounts],
                  ["next7", data.totals.bookingsNext7Days],
                  ["last24", data.totals.bookingsLast24h],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt>{t(`system.total.${k}` as MessageKey)}</dt>
                  <dd className="text-right font-medium tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </Card>
      </div>
    </div>
  );
}

export default function SystemStatusPage() {
  return (
    <AppShell>
      <PageHeader title={t("system.title")} help={t("system.subtitle")} helpLabel={t("console.howItWorks")} />
      <Status />
    </AppShell>
  );
}
