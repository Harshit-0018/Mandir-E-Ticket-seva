"use client";

import {
  type BookingPause,
  type DashboardSession,
  type OpsDashboard,
  type ScheduleOverview,
  templeRoleAllows,
} from "@mds/contracts";
import {
  Alert,
  Badge,
  Button,
  Card,
  cx,
  EmptyState,
  PageHeader,
  SelectField,
  Spinner,
  TextField,
} from "@mds/ui-web";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { CurrentCrowdList, formatClock, formatDateTime, istInputToIso } from "@/components/crowd-values";
import { AlertsCard } from "@/components/crowd-v2";
import { EmergencyCard } from "@/components/emergency-card";
import { QuickCrowd } from "@/components/quick-crowd";
import { AlertOfficeButton, StaffAlertsBanner } from "@/components/staff-alerts";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

// Gate alerts should reach the office quickly, so the page refreshes every 15 seconds.
const REFRESH_MS = 15_000;

/** "2026-12-14" → "Monday, 14 December 2026" (the temple's own date, in Indian time). */
function formatDay(date: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T12:00:00+05:30`));
}

function Tile({
  label,
  value,
  note,
  progress,
  big = false,
}: {
  label: string;
  value: number;
  note?: string;
  progress?: number;
  big?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4">
      <span className="text-sm text-text-muted">{label}</span>
      <span className={cx("font-semibold tabular-nums", big ? "text-4xl" : "text-2xl")}>{value}</span>
      {note && <span className="text-sm text-text-muted">{note}</span>}
      {progress !== undefined && <Meter value={progress} label={note ?? label} />}
    </div>
  );
}

/** A thin bar for "how full" or "how many have entered", with the number also given in words. */
function Meter({
  value,
  label,
  tone = "primary",
}: {
  value: number;
  label: string;
  tone?: "primary" | "success";
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="mt-1 h-2 overflow-hidden rounded-full bg-surface-muted"
    >
      <div
        className={cx("h-full rounded-full", tone === "success" ? "bg-success" : "bg-primary")}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

type SessionState = "now" | "done" | "later" | "closed";

function sessionState(s: DashboardSession, now: number): SessionState {
  if (s.status === "CLOSED") return "closed";
  if (Date.parse(s.endsAt) <= now) return "done";
  if (Date.parse(s.startsAt) <= now) return "now";
  return "later";
}

const STATE_BADGE: Record<SessionState, "success" | "neutral" | "info" | "warning"> = {
  now: "success",
  done: "neutral",
  later: "info",
  closed: "warning",
};

/** A highlighted session (now or next): how full it is and how many have entered. */
function SessionCard({ s, title, state }: { s: DashboardSession; title: string; state: SessionState }) {
  const fill = s.capacity > 0 ? s.people / s.capacity : 0;
  const entered = s.people > 0 ? s.admitted / s.people : 0;
  return (
    <div
      className={cx(
        "flex flex-col gap-3 rounded-lg border p-4",
        state === "now" ? "border-success/50 bg-success/5" : "border-border bg-surface",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-text-muted uppercase">{title}</span>
        <Badge tone={STATE_BADGE[state]}>{t(`ops.state.${state}`)}</Badge>
      </div>
      <div>
        <p className="text-2xl font-semibold whitespace-nowrap tabular-nums">
          {s.localStart}–{s.localEnd}
        </p>
        <p className="font-medium">{s.darshanTypeName}</p>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm">
          {t("ops.sessionBooked", { people: s.people, capacity: s.capacity })} ·{" "}
          {t("ops.percentFull", { percent: Math.round(fill * 100) })}
        </span>
        <Meter value={fill} label={t("ops.capacityLabel", { people: s.people, capacity: s.capacity })} />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm">{t("ops.sessionEntered", { admitted: s.admitted })}</span>
        <Meter
          value={entered}
          tone="success"
          label={t("ops.enteredLabel", { admitted: s.admitted, people: s.people })}
        />
      </div>
    </div>
  );
}

/** One line per session in the full list. */
function SessionRow({ s, state }: { s: DashboardSession; state: SessionState }) {
  const fill = s.capacity > 0 ? s.people / s.capacity : 0;
  return (
    <tr className={cx("border-t border-border", state === "done" && "text-text-muted")}>
      <td className="py-2 pr-3 font-medium whitespace-nowrap tabular-nums">
        {s.localStart}–{s.localEnd}
      </td>
      <td className="py-2 pr-3">{s.darshanTypeName}</td>
      <td className="py-2 pr-3">
        <div className="flex min-w-32 flex-col gap-1">
          <span className="text-sm tabular-nums">
            {t("ops.sessionBooked", { people: s.people, capacity: s.capacity })}
          </span>
          <Meter value={fill} label={t("ops.capacityLabel", { people: s.people, capacity: s.capacity })} />
        </div>
      </td>
      <td className="py-2 pr-3 tabular-nums">{s.admitted}</td>
      <td className="py-2">
        <Badge tone={STATE_BADGE[state]}>{t(`ops.state.${state}`)}</Badge>
      </td>
    </tr>
  );
}

function QuickLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-4 text-sm font-semibold hover:border-text/40"
    >
      {children}
    </Link>
  );
}

function Today() {
  const { templeId } = useParams<{ templeId: string }>();
  const { state } = useSession();
  const membership =
    state.status === "ready" ? state.me.memberships.find((m) => m.templeId === templeId) : undefined;
  const canPause = membership ? templeRoleAllows(membership.role, "bookings.pause") : false;
  const canAck = membership ? templeRoleAllows(membership.role, "crowd.record") : false;
  const allows = (p: Parameters<typeof templeRoleAllows>[1]) =>
    membership ? templeRoleAllows(membership.role, p) : false;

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
            ? `${formatDay(data.date)} · ${t("ops.updated", { time: formatClock(new Date().toISOString()) })} · ${t("ops.live")}`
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
          <StaffAlertsBanner
            templeId={templeId}
            alerts={data.staffAlerts}
            canResolve={canAck}
            onChanged={() => void load()}
          />
          {data.emergency && (
            <EmergencyCard
              templeId={templeId}
              canManage={canPause}
              current={data.emergency}
              onChange={() => void load()}
            />
          )}
          <nav aria-label={t("ops.quickActions")} className="flex flex-wrap gap-2">
            {allows("checkin.perform") && (
              <QuickLink href={`/temples/${templeId}/scan`}>{t("ops.actionScan")}</QuickLink>
            )}
            {allows("crowd.record") && (
              <QuickLink href={`/temples/${templeId}/crowd`}>{t("ops.actionCrowd")}</QuickLink>
            )}
            {allows("announcements.manage") && (
              <QuickLink href={`/temples/${templeId}/announcements`}>{t("ops.actionAnnounce")}</QuickLink>
            )}
            {allows("bookings.read") && (
              <QuickLink href={`/temples/${templeId}/bookings`}>{t("ops.actionBookings")}</QuickLink>
            )}
            {allows("crowd.record") && !allows("bookings.pause") && (
              <AlertOfficeButton templeId={templeId} size="sm" />
            )}
          </nav>

          <section aria-label={t("ops.bookings")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile big label={t("ops.people")} value={data.bookings.people} />
            <Tile
              big
              label={t("ops.admitted")}
              value={data.bookings.admitted}
              note={t("ops.admittedOf", { people: data.bookings.people })}
              progress={data.bookings.people > 0 ? data.bookings.admitted / data.bookings.people : 0}
            />
            <Tile big label={t("ops.entered15")} value={data.admittedLast15m} />
            <Tile big label={t("ops.lastHour")} value={data.admittedLastHour} />
          </section>
          <section aria-label={t("ops.cancelled")} className="grid grid-cols-3 gap-3">
            <Tile label={t("ops.bookings")} value={data.bookings.confirmed} />
            <Tile label={t("ops.noShow")} value={data.bookings.noShow} />
            <Tile label={t("ops.cancelled")} value={data.bookings.cancelled} />
          </section>

          <Sessions sessions={data.sessions} templeId={templeId} canManage={allows("schedule.manage")} />

          <div className={cx("grid gap-6", canAck && "xl:grid-cols-2")}>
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
            {canAck && (
              <QuickCrowd
                templeId={templeId}
                onSaved={() => void load()}
                detailedHref={`/temples/${templeId}/crowd`}
              />
            )}
          </div>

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

/** Now and next as cards, then a compact list of the coming sessions (all of them on request). */
function Sessions({
  sessions,
  templeId,
  canManage,
}: {
  sessions: DashboardSession[];
  templeId: string;
  canManage: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const now = Date.now();
  const rows = sessions.map((s) => ({ s, state: sessionState(s, now) }));
  const current = rows.filter((r) => r.state === "now");
  const coming = rows.filter((r) => r.state === "later");
  const next = coming[0];
  const visible = showAll ? rows : rows.filter((r) => r.state === "now" || r.state === "later").slice(0, 6);
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{t("ops.sessions")}</h2>
      {sessions.length === 0 ? (
        <EmptyState
          title={t("ops.noSessionsTitle")}
          action={
            canManage ? (
              <Link
                href={`/temples/${templeId}/schedule`}
                className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-on-primary"
              >
                {t("ops.openSchedule")}
              </Link>
            ) : undefined
          }
        >
          {canManage ? t("ops.noSessions") : t("ops.noSessionsReadOnly")}
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {current.map((r) => (
              <SessionCard key={r.s.slotId} s={r.s} state="now" title={t("ops.nowSession")} />
            ))}
            {current.length === 0 && (
              <p className="flex items-center rounded-lg border border-dashed border-border p-4 text-text-muted">
                {next ? t("ops.noSessionNow") : t("ops.allDone")}
              </p>
            )}
            {next && <SessionCard s={next.s} state="later" title={t("ops.nextSession")} />}
          </div>
          {visible.length > 0 && (
            <div className="overflow-x-auto" tabIndex={0} aria-label={t("ops.sessions")}>
              <table className="w-full text-left text-sm">
                <thead className="text-text-muted">
                  <tr>
                    <th className="py-2 pr-3 font-medium">{t("ops.colTime")}</th>
                    <th className="py-2 pr-3 font-medium">{t("ops.colDarshan")}</th>
                    <th className="py-2 pr-3 font-medium">{t("ops.colBooked")}</th>
                    <th className="py-2 pr-3 font-medium">{t("ops.admitted")}</th>
                    <th className="py-2 font-medium">{t("ops.colStatus")}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <SessionRow key={r.s.slotId} s={r.s} state={r.state} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows.length > visible.length || showAll ? (
            <Button variant="ghost" className="self-start" onClick={() => setShowAll((v) => !v)}>
              {showAll ? t("ops.showFewer") : t("ops.showAll", { count: rows.length })}
            </Button>
          ) : null}
        </>
      )}
    </Card>
  );
}

export default function TodayPage() {
  return (
    <AppShell>
      <Today />
    </AppShell>
  );
}
