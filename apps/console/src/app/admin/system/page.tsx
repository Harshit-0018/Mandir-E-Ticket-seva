"use client";

import { type OutboxFailure, platformRolesAllow, type SystemStatus } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Badge, Button, Card, PageHeader, Spinner } from "@mds/ui-web";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { systemHealthy } from "@/lib/system-health";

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
  const healthy = systemHealthy(data);
  const ai = data.naradAi;
  const day = ai?.today;
  const completed = day ? day.accepted + day.rejected + day.failures : 0;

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

      {ai && (
        <Card>
          <section className="flex flex-col gap-3" aria-labelledby="ai-status">
            <h2 id="ai-status" className="text-lg font-semibold">
              {t("system.ai")}
            </h2>
            {!ai.enabled ? (
              <p>{t("system.aiOff")}</p>
            ) : !day ? (
              <p>{t("system.aiUnknown")}</p>
            ) : (
              <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  [t("system.aiCalls"), day.requests + " / " + ai.limit],
                  [t("system.aiAccepted"), day.accepted],
                  [t("system.aiRate"), completed ? Math.round((day.accepted * 100) / completed) + "%" : "—"],
                  [t("system.aiFail"), day.failures],
                  [t("system.aiRejected"), day.rejected],
                  [t("system.aiPrivate"), day.private],
                  [t("system.aiBlocked"), day.blocked],
                  [t("system.aiTokens"), day.tokens + " / " + day.metered],
                ].map(([key, value]) => (
                  <div key={key}>
                    <dt className="text-sm text-text-muted">{key}</dt>
                    <dd className="text-lg font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        </Card>
      )}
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
                  {j.name === "forecast" && j.status !== "OK" && (
                    <p className="w-full text-xs text-text-muted">{t("system.forecastLate")}</p>
                  )}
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

      {data.outbox.failures.length > 0 && (
        <FailedMessages failures={data.outbox.failures} onDone={() => void load()} />
      )}
    </div>
  );
}

const EVENT_LABEL: Record<string, MessageKey> = {
  "catalog.temple_published": "system.event.catalog.temple_published",
  "booking.confirmed": "system.event.booking.confirmed",
  "booking.cancelled": "system.event.booking.cancelled",
  "booking.reminder": "system.event.booking.reminder",
  "booking.refund_due": "system.event.booking.refund_due",
  "waitlist.offered": "system.event.waitlist.offered",
  "tenancy.invitation_created": "system.event.tenancy.invitation_created",
  "tenancy.join_request_received": "system.event.tenancy.join_request_received",
  "crowd.low_for_watchers": "system.event.crowd.low_for_watchers",
};

/** Messages that gave up after every retry: what kind, why (latest error) and a way to send them again. */
function FailedMessages({ failures, onDone }: { failures: OutboxFailure[]; onDone: () => void }) {
  const { state } = useSession();
  const canRetry =
    state.status === "ready" && platformRolesAllow(state.me.platformRoles, "platform.system.manage");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function retry(eventType?: string) {
    setBusy(eventType ?? "all");
    setError(null);
    setNotice(null);
    const { data, error: err } = await api.POST("/v1/admin/system/outbox/retry", {
      body: eventType ? { eventType } : {},
    });
    setBusy(null);
    if (!data) return setError(problemMessage(err));
    setNotice(t("system.retried", { count: data.requeued }));
    onDone();
  }

  return (
    <Card>
      <section aria-labelledby="failed-h" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="failed-h" className="text-lg font-semibold">
            {t("system.failedTitle")}
          </h2>
          {canRetry && (
            <Button size="sm" variant="secondary" loading={busy === "all"} onClick={() => void retry()}>
              {t("system.retryAll")}
            </Button>
          )}
        </div>
        <p className="text-sm text-text-muted">{t("system.failedHelp")}</p>
        {notice && <Alert tone="success">{notice}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        <div className="overflow-x-auto rounded-lg border border-border" tabIndex={0}>
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-surface-muted/60">
              <tr>
                <th scope="col" className="px-3 py-2">
                  {t("system.failed.kind")}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t("system.failed.count")}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t("system.failed.last")}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t("system.failed.error")}
                </th>
                {canRetry && <th scope="col" className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody>
              {failures.map((f) => (
                <tr key={f.eventType} className="align-top">
                  <th scope="row" className="px-3 py-2.5 font-medium">
                    {EVENT_LABEL[f.eventType] ? t(EVENT_LABEL[f.eventType]!) : f.eventType}
                    <span className="block font-mono text-xs font-normal text-text-muted">{f.eventType}</span>
                  </th>
                  <td className="px-3 py-2.5 tabular-nums">{f.count}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-text-muted">
                    {clock.format(new Date(f.lastFailedAt))}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs break-words">{f.lastError ?? "—"}</td>
                  {canRetry && (
                    <td className="px-3 py-2.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy === f.eventType}
                        onClick={() => void retry(f.eventType)}
                      >
                        {t("system.retry")}
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Card>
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
