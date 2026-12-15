"use client";

import {
  type BookingPause,
  type ProvenancedValue,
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
import {
  ClassBadge,
  CurrentCrowdList,
  formatClock,
  formatDateTime,
  istInputToIso,
} from "@/components/crowd-values";
import type { MessageKey } from "@mds/i18n";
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

/** A headline figure: what staff look at first. */
function Kpi({
  label,
  value,
  note,
  progress,
  footer,
}: {
  label: string;
  value: ReactNode;
  note?: string;
  progress?: number;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border bg-surface p-4 sm:p-5">
      <span className="text-sm font-medium text-text-muted">{label}</span>
      <span className="text-3xl leading-tight font-semibold tabular-nums sm:text-[2.1rem]">{value}</span>
      {note && <span className="text-sm text-text-muted">{note}</span>}
      {progress !== undefined && <Meter value={progress} label={note ?? label} tone="success" />}
      {footer}
    </div>
  );
}

/** A secondary figure in the strip under the headline figures. */
function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3">
      <dt className="text-xs font-medium text-text-muted">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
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

const ACTION_ICONS = {
  scan: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 12h8",
  crowd: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 11a2.5 2.5 0 1 0 0-5M17 14a5 5 0 0 1 4 6",
  announce: "M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 0 1 0 6",
  bookings: "M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM14 7v12",
} as const;

function QuickLink({
  href,
  icon,
  primary = false,
  children,
}: {
  href: string;
  icon: keyof typeof ACTION_ICONS;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors",
        primary
          ? "bg-primary text-on-primary hover:bg-primary-hover"
          : "border border-border bg-surface hover:bg-surface-muted",
      )}
    >
      <svg
        aria-hidden="true"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={ACTION_ICONS[icon]} />
      </svg>
      {children}
    </Link>
  );
}

/** When the figures were last fetched, and whether they are still fresh (offline or a failed refresh). */
function Freshness({ at, failed }: { at: Date | null; failed: boolean }) {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!at) return null;
  const time = formatClock(at.toISOString());
  const stale = !online || failed;
  return (
    <p
      role="status"
      className={cx(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium",
        stale ? "border-warning/50 text-warning" : "border-border text-text-muted",
      )}
    >
      <span aria-hidden="true" className={cx("size-2 rounded-full", stale ? "bg-warning" : "bg-success")} />
      {!online
        ? t("ops.offlineSince", { time })
        : failed
          ? t("ops.staleSince", { time })
          : `${t("ops.updated", { time })} · ${t("ops.live")}`}
    </p>
  );
}

/** The whole-temple crowd reading (or the first gate), for the headline figures. */
function headlineZone(crowd: OpsDashboard["crowd"]) {
  return crowd.zones.find((z) => !z.gateId) ?? crowd.zones[0];
}

function ValueMeta({ v }: { v: ProvenancedValue<unknown> }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
      <ClassBadge dataClass={v.dataClass} />
      <span>{formatClock(v.asOf)}</span>
      {v.stale && <Badge tone="warning">{t("crowd.stale")}</Badge>}
    </span>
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

  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: d, error: err } = await api.GET("/v1/temples/{templeId}/dashboard", {
        params: { path: { templeId } },
      });
      if (d) {
        setData(d);
        setError(null);
        setFailed(false);
        setFetchedAt(new Date());
      } else {
        setFailed(true);
        setError(problemMessage(err));
      }
    } catch {
      // Network gone: keep the last figures on screen, marked as not fresh.
      setFailed(true);
    }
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

  const zone = data ? headlineZone(data.crowd) : undefined;
  const noReading = <span className="text-text-muted">—</span>;

  return (
    <>
      <PageHeader
        title={t("ops.title")}
        subtitle={data ? formatDay(data.date) : undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Freshness at={fetchedAt} failed={failed} />
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              {t("ops.refresh")}
            </Button>
          </div>
        }
      />
      {error && !data && <Alert tone="error">{error}</Alert>}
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
          <nav aria-label={t("ops.quickActions")} className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {allows("checkin.perform") && (
              <QuickLink primary icon="scan" href={`/temples/${templeId}/scan`}>
                {t("ops.actionScan")}
              </QuickLink>
            )}
            {allows("crowd.record") && (
              <QuickLink icon="crowd" href={`/temples/${templeId}/crowd`}>
                {t("ops.actionCrowd")}
              </QuickLink>
            )}
            {allows("announcements.manage") && (
              <QuickLink icon="announce" href={`/temples/${templeId}/announcements`}>
                {t("ops.actionAnnounce")}
              </QuickLink>
            )}
            {allows("bookings.read") && membership?.role !== "gate_staff" && (
              <QuickLink icon="bookings" href={`/temples/${templeId}/bookings`}>
                {t("ops.actionBookings")}
              </QuickLink>
            )}
            {allows("crowd.record") && !allows("bookings.pause") && (
              <AlertOfficeButton templeId={templeId} size="sm" />
            )}
          </nav>

          <section aria-label={t("ops.glance")} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Kpi
              label={t("ops.people")}
              value={data.bookings.people}
              note={t("ops.inBookings", { count: data.bookings.confirmed })}
            />
            <Kpi
              label={t("ops.admitted")}
              value={data.bookings.admitted}
              note={t("ops.admittedOf", { people: data.bookings.people })}
              progress={data.bookings.people > 0 ? data.bookings.admitted / data.bookings.people : 0}
            />
            <Kpi
              label={t("ops.crowdNow")}
              value={zone?.level ? t(`crowd.level.${zone.level.value}` as MessageKey) : noReading}
              note={zone?.level ? undefined : t("ops.noReading")}
              footer={zone?.level && <ValueMeta v={zone.level} />}
            />
            <Kpi
              label={t("crowd.wait")}
              value={
                zone?.wait
                  ? zone.wait.value.min === zone.wait.value.max
                    ? t("crowd.waitExact", { min: zone.wait.value.min })
                    : t("crowd.waitRange", { min: zone.wait.value.min, max: zone.wait.value.max })
                  : noReading
              }
              note={zone?.wait ? undefined : t("ops.noReading")}
              footer={zone?.wait && <ValueMeta v={zone.wait} />}
            />
          </section>
          <dl
            aria-label={t("ops.moreFigures")}
            className="grid grid-cols-2 divide-border overflow-hidden rounded-lg border border-border bg-surface sm:grid-cols-4 sm:divide-x"
          >
            <Stat label={t("ops.entered15")} value={data.admittedLast15m} />
            <Stat label={t("ops.lastHour")} value={data.admittedLastHour} />
            <Stat label={t("ops.noShow")} value={data.bookings.noShow} />
            <Stat label={t("ops.cancelled")} value={data.bookings.cancelled} />
          </dl>

          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(20rem,1fr)]">
            <div className="flex min-w-0 flex-col gap-6">
              <Sessions sessions={data.sessions} templeId={templeId} canManage={allows("schedule.manage")} />
              <Card>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-lg font-semibold">{t("crowdc.current")}</h2>
                  <Link
                    href={`/temples/${templeId}/crowd`}
                    className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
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

            <div className="flex min-w-0 flex-col gap-6">
              <AlertsCard
                templeId={templeId}
                canAck={canAck}
                initial={data.alerts}
                onChange={() => void load()}
              />
              <Card>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-lg font-semibold">{t("ops.activeAnnouncements")}</h2>
                  {allows("announcements.manage") && (
                    <Link
                      href={`/temples/${templeId}/announcements`}
                      className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {t("ann.title")}
                    </Link>
                  )}
                </div>
                {data.announcements.length === 0 ? (
                  <p className="mt-2 text-sm text-text-muted">{t("ops.noAnnouncements")}</p>
                ) : (
                  <ul className="mt-3 flex flex-col gap-2">
                    {data.announcements.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center gap-2">
                        <Badge
                          tone={
                            a.severity === "URGENT"
                              ? "warning"
                              : a.severity === "ADVISORY"
                                ? "info"
                                : "neutral"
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
              <Pauses
                data={data}
                types={types}
                canPause={canPause}
                busy={busy}
                confirm={confirm}
                setConfirm={setConfirm}
                resume={resume}
                pause={pause}
                form={form}
                setForm={setForm}
                formError={formError}
              />
              {!data.emergency && (
                <EmergencyCard
                  templeId={templeId}
                  canManage={canPause}
                  current={null}
                  onChange={() => void load()}
                />
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

type PauseForm = { darshanTypeId: string; reason: string; until: string };

/** Paused online bookings, and (for managers) the form to pause them. */
function Pauses({
  data,
  types,
  canPause,
  busy,
  confirm,
  setConfirm,
  resume,
  pause,
  form,
  setForm,
  formError,
}: {
  data: OpsDashboard;
  types: ScheduleOverview["darshanTypes"];
  canPause: boolean;
  busy: string | null;
  confirm: string | null;
  setConfirm: (id: string | null) => void;
  resume: (p: BookingPause) => Promise<void>;
  pause: (e: FormEvent) => Promise<void>;
  form: PauseForm;
  setForm: (f: PauseForm) => void;
  formError: string | null;
}) {
  return (
    <Card>
      <h2 className="text-lg font-semibold">{t("ops.pauses")}</h2>
      {data.pauses.length === 0 ? (
        <p className="mt-2 text-sm text-text-muted">{t("ops.noPauses")}</p>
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
        <form
          onSubmit={(e) => void pause(e)}
          className="mt-4 flex flex-col gap-3 border-t border-border pt-4"
        >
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
              <p
                className={cx(
                  "flex items-center rounded-lg border border-dashed border-border p-4 text-text-muted",
                  !next && "md:col-span-2 xl:col-span-3",
                )}
              >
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
