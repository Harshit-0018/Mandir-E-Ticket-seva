"use client";

import { type ScheduleOverview, templeRoleAllows } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Badge, Card, EmptyState, PageHeader, Spinner } from "@mds/ui-web";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { DarshanTypeForm, type FieldIssue } from "@/components/darshan-type-form";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

function Schedule() {
  const { templeId } = useParams<{ templeId: string }>();
  const { state } = useSession();
  const membership =
    state.status === "ready" ? state.me.memberships.find((m) => m.templeId === templeId) : undefined;
  const canManage = membership ? templeRoleAllows(membership.role, "schedule.manage") : false;

  const [data, setData] = useState<ScheduleOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [issues, setIssues] = useState<FieldIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(async () => {
    const { data: d, error: err } = await api.GET("/v1/temples/{templeId}/schedule", {
      params: { path: { templeId } },
    });
    if (d) setData(d);
    else setError(problemMessage(err));
  }, [templeId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PageHeader title={t("sched.title")} help={t("sched.subtitle")} helpLabel={t("console.howItWorks")} />
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      {!data && !error && <Spinner label={t("common.loading")} />}
      {data && !data.schedulable && (
        <Alert tone="info">{t("sched.notSchedulable", { mode: data.bookingMode })}</Alert>
      )}

      {data && data.schedulable && (
        <>
          {data.darshanTypes.length === 0 ? (
            <EmptyState title={t("sched.empty")}>{t("sched.emptyHelp")}</EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {data.darshanTypes.map((d) => (
                <li key={d.id}>
                  <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold">{d.nameEn}</h2>
                        <Badge tone={d.status === "ACTIVE" ? "success" : "neutral"}>
                          {t(`sched.status.${d.status}` as MessageKey)}
                        </Badge>
                      </div>
                      <p className="text-sm text-text-muted">
                        {d.code} · {t("avail.duration", { minutes: d.durationMinutes })} ·{" "}
                        {t("avail.groupSize", { count: d.maxGroupSize })}
                      </p>
                    </div>
                    <Link
                      href={`/temples/${templeId}/schedule/${d.id}`}
                      aria-label={`${t("sched.open")}: ${d.nameEn}`}
                      className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 font-medium text-on-primary hover:bg-primary-hover"
                    >
                      {t("sched.open")}
                    </Link>
                  </Card>
                </li>
              ))}
            </ul>
          )}

          {canManage && (
            <Card className="flex flex-col gap-4">
              <h2 className="text-lg font-semibold">{t("sched.newType")}</h2>
              <DarshanTypeForm
                key={formKey}
                submitLabel={t("sched.createType")}
                busy={busy}
                issues={issues}
                onSubmit={async (input) => {
                  setBusy(true);
                  setError(null);
                  setNotice(null);
                  setIssues([]);
                  try {
                    const { data: d, error: err } = await api.POST("/v1/temples/{templeId}/darshan-types", {
                      params: { path: { templeId } },
                      body: input as never,
                    });
                    if (d) {
                      setNotice(t("sched.created"));
                      setFormKey((k) => k + 1);
                      await load();
                    } else {
                      setIssues(((err ?? {}) as { errors?: FieldIssue[] }).errors ?? []);
                      setError(problemMessage(err));
                    }
                  } catch {
                    setError(t("common.networkError"));
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </Card>
          )}
        </>
      )}
    </>
  );
}

export default function SchedulePage() {
  return (
    <AppShell>
      <Schedule />
    </AppShell>
  );
}
