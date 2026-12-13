"use client";

import {
  type BookingPause,
  type OpsDashboard,
  type ScheduleOverview,
  templeRoleAllows,
} from "@mds/contracts";
import { Alert, Badge, Button, Card, PageHeader, SelectField, Spinner, TextField } from "@mds/ui-web";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { CurrentCrowdList, formatClock, formatDateTime, istInputToIso } from "@/components/crowd-values";
import { AlertsCard } from "@/components/crowd-v2";
import { EmergencyCard } from "@/components/emergency-card";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

const REFRESH_MS = 30_000;

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col rounded-md border border-border bg-surface p-4">
      <span className="text-sm text-text-muted">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function Today() {
  const { templeId } = useParams<{ templeId: string }>();
  const { state } = useSession();
  const membership =
    state.status === "ready" ? state.me.memberships.find((m) => m.templeId === templeId) : undefined;
  const canPause = membership ? templeRoleAllows(membership.role, "bookings.pause") : false;
  const canAck = membership ? templeRoleAllows(membership.role, "crowd.record") : false;

  const [data, setData] = useState<OpsDashboard | null>(null);
  const [types, setTypes] = useState<ScheduleOverview["darshanTypes"]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [form, setForm] = useState({ darshanTypeId: "", reason: "", until: "" });
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: d, error: err } = await api.GET("/v1/temples/{templeId}/dashboard", {
      params: { path: { templeId } },
    });
    if (d) {
      setData(d);
      setError(null);
    } else setError(problemMessage(err));
  }, [templeId]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!canPause) return;
    void api
      .GET("/v1/temples/{templeId}/schedule", { params: { path: { templeId } } })
      .then(({ data: d }) => d && setTypes(d.darshanTypes.filter((x) => x.status === "ACTIVE")));
  }, [templeId, canPause]);

  async function pause(e: FormEvent) {
    e.preventDefault();
    setBusy("pause");
    setFormError(null);
    const { error: err } = await api.POST("/v1/temples/{templeId}/pauses", {
      params: { path: { templeId } },
      body: {
        darshanTypeId: form.darshanTypeId || null,
        reason: form.reason.trim(),
        endsAt: form.until ? istInputToIso(form.until) : null,
      },
    });
    setBusy(null);
    if (err) return setFormError(problemMessage(err));
    setForm({ darshanTypeId: "", reason: "", until: "" });
    await load();
  }

  async function resume(p: BookingPause) {
    setBusy(p.id);
    const { error: err } = await api.DELETE("/v1/temples/{templeId}/pauses/{pauseId}", {
      params: { path: { templeId, pauseId: p.id } },
    });
    setBusy(null);
    setConfirm(null);
    if (err) return setError(problemMessage(err));
    await load();
  }

  return (
    <>
      <PageHeader
        title={t("ops.title")}
        subtitle={
          data
            ? `${data.date} · ${t("ops.updated", { time: formatClock(new Date().toISOString()) })}`
            : undefined
        }
        actions={
          <Button variant="secondary" onClick={() => void load()}>
            {t("ops.refresh")}
          </Button>
        }
      />
      {error && <Alert tone="error">{error}</Alert>}
      {!data && !error && <Spinner label={t("common.loading")} />}
      {data && (
        <>
          {data.emergency && (
            <EmergencyCard
              templeId={templeId}
              canManage={canPause}
              current={data.emergency}
              onChange={() => void load()}
            />
          )}
          <section
            aria-label={t("ops.bookings")}
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
          >
            <Tile label={t("ops.bookings")} value={data.bookings.confirmed} />
            <Tile label={t("ops.people")} value={data.bookings.people} />
            <Tile label={t("ops.admitted")} value={data.bookings.admitted} />
            <Tile label={t("ops.lastHour")} value={data.admittedLastHour} />
            <Tile label={t("ops.noShow")} value={data.bookings.noShow} />
            <Tile label={t("ops.cancelled")} value={data.bookings.cancelled} />
          </section>

          {!data.emergency && (
            <EmergencyCard
              templeId={templeId}
              canManage={canPause}
              current={null}
              onChange={() => void load()}
            />
          )}

          <AlertsCard
            templeId={templeId}
            canAck={canAck}
            initial={data.alerts}
            onChange={() => void load()}
          />

          <Card>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">{t("crowdc.current")}</h2>
              <Link href={`/temples/${templeId}/crowd`} className="text-sm underline underline-offset-4">
                {t("crowdc.record")}
              </Link>
            </div>
            <div className="mt-3">
              <CurrentCrowdList crowd={data.crowd} />
            </div>
          </Card>

          <Card>
            <h2 className="text-lg font-semibold">{t("ops.pauses")}</h2>
            {data.pauses.length === 0 ? (
              <p className="mt-2 text-text-muted">{t("ops.noPauses")}</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {data.pauses.map((p) => {
                  const what = p.darshanTypeName ?? t("ops.pauseAll");
                  return (
                    <li
                      key={p.id}
                      className="flex flex-col gap-2 rounded-md border border-danger/40 bg-danger/5 p-3"
                    >
                      <p>
                        <span className="font-semibold">{what}</span>: {p.reason}
                      </p>
                      <p className="text-sm text-text-muted">
                        {t("ops.pausedSince", { time: formatDateTime(p.startsAt) })}
                        {p.endsAt && <> {t("ops.pausedUntil", { time: formatDateTime(p.endsAt) })}</>}
                      </p>
                      {canPause &&
                        (confirm === p.id ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="text-sm">{t("ops.resumeConfirm", { what })}</span>
                            <Button size="sm" loading={busy === p.id} onClick={() => void resume(p)}>
                              {t("ops.resume")}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                              {t("common.cancel")}
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="self-start"
                            onClick={() => setConfirm(p.id)}
                          >
                            {t("ops.resume")}
                          </Button>
                        ))}
                    </li>
                  );
                })}
              </ul>
            )}
            {canPause && types.length > 0 && (
              <form onSubmit={pause} className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <SelectField
                    label={t("ops.pauseType")}
                    value={form.darshanTypeId}
                    onChange={(e) => setForm({ ...form, darshanTypeId: e.target.value })}
                  >
                    <option value="">{t("ops.pauseAll")}</option>
                    {types.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.nameEn}
                      </option>
                    ))}
                  </SelectField>
                  <TextField
                    label={t("ops.pauseUntil")}
                    type="datetime-local"
                    value={form.until}
                    onChange={(e) => setForm({ ...form, until: e.target.value })}
                  />
                </div>
                <TextField
                  label={t("ops.pauseReason")}
                  value={form.reason}
                  required
                  minLength={3}
                  maxLength={200}
                  error={formError}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                />
                <Button type="submit" variant="danger" className="self-start" loading={busy === "pause"}>
                  {t("ops.pause")}
                </Button>
              </form>
            )}
          </Card>

          <Card>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">{t("ops.activeAnnouncements")}</h2>
              <Link
                href={`/temples/${templeId}/announcements`}
                className="text-sm underline underline-offset-4"
              >
                {t("ann.title")}
              </Link>
            </div>
            {data.announcements.length === 0 ? (
              <p className="mt-2 text-text-muted">{t("ops.noAnnouncements")}</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {data.announcements.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2">
                    <Badge
                      tone={
                        a.severity === "URGENT" ? "warning" : a.severity === "ADVISORY" ? "info" : "neutral"
                      }
                    >
                      {t(`announce.severity.${a.severity}`)}
                    </Badge>
                    <span className="font-medium">{a.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </>
  );
}

export default function TodayPage() {
  return (
    <AppShell>
      <Today />
    </AppShell>
  );
}
