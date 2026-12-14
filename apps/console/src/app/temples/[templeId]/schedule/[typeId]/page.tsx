"use client";

import {
  type DarshanTypeSchedule,
  type ExceptionKind,
  type ScheduleExceptionInput,
  type SlotList,
  templeRoleAllows,
} from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import {
  Alert,
  Badge,
  Button,
  Card,
  PageHeader,
  SelectField,
  Spinner,
  TextField,
  HowItWorks,
} from "@mds/ui-web";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { DarshanTypeForm, type FieldIssue } from "@/components/darshan-type-form";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

const DAYS = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const dayName = (d: number) => t(`day.${d}` as MessageKey);
/** Today's date in India (IST, UTC+05:30). */
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const dateFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const fmtDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00Z`));

type Section = "details" | "windows" | "exceptions" | "slots";

function Panel({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {help && <HowItWorks label={t("console.howItWorks")}>{help}</HowItWorks>}
      </div>
      {children}
    </Card>
  );
}

function DarshanTypeDetail() {
  const { templeId, typeId } = useParams<{ templeId: string; typeId: string }>();
  const { state } = useSession();
  const membership =
    state.status === "ready" ? state.me.memberships.find((m) => m.templeId === templeId) : undefined;
  const canManage = membership ? templeRoleAllows(membership.role, "schedule.manage") : false;
  const path = { params: { path: { templeId, typeId } } };

  const [data, setData] = useState<DarshanTypeSchedule | null>(null);
  const [error, setError] = useState<{ section: Section | "page"; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [issues, setIssues] = useState<FieldIssue[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);

  const load = useCallback(async () => {
    const { data: d, error: err } = await api.GET("/v1/temples/{templeId}/darshan-types/{typeId}", {
      params: { path: { templeId, typeId } },
    });
    if (d) setData(d);
    else setError({ section: "page", message: problemMessage(err) });
  }, [templeId, typeId]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Runs a mutation that returns the updated schedule; shows success or the API's problem details. */
  async function mutate(
    key: string,
    section: Section,
    call: () => Promise<{ data?: DarshanTypeSchedule; error?: unknown }>,
    success: string,
  ): Promise<boolean> {
    setBusy(key);
    setError(null);
    setNotice(null);
    setIssues([]);
    try {
      const { data: d, error: err } = await call();
      if (d) {
        setData(d);
        setNotice(success);
        return true;
      }
      setIssues(((err ?? {}) as { errors?: FieldIssue[] }).errors ?? []);
      setError({ section, message: problemMessage(err) });
      return false;
    } catch {
      setError({ section, message: t("common.networkError") });
      return false;
    } finally {
      setBusy(null);
    }
  }

  if (!data)
    return error ? <Alert tone="error">{error.message}</Alert> : <Spinner label={t("common.loading")} />;
  const d = data.darshanType;
  const errorFor = (s: Section) =>
    error?.section === s ? <Alert tone="error">{error.message}</Alert> : null;

  return (
    <>
      <Link
        href={`/temples/${templeId}/schedule`}
        className="text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        ← {t("sched.back")}
      </Link>
      <PageHeader title={d.nameEn} help={t("sched.subtitle")} helpLabel={t("console.howItWorks")} />
      {notice && <Alert tone="success">{notice}</Alert>}

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={d.status === "ACTIVE" ? "success" : "neutral"}>
            {t(`sched.status.${d.status}` as MessageKey)}
          </Badge>
          {d.status === "ACTIVE" && (
            <span className="text-sm">
              {t("sched.upcoming", {
                open: data.upcoming.openSlots,
                from: fmtDate(data.upcoming.from),
                to: fmtDate(data.upcoming.to),
              })}
            </span>
          )}
          {data.upcoming.needsReview > 0 && (
            <Badge tone="warning">{t("sched.needsReview", { count: data.upcoming.needsReview })}</Badge>
          )}
        </div>
        {data.lastChange && (
          <p className="text-sm text-text-muted">{t("sched.lastChange", data.lastChange)}</p>
        )}
        {canManage && (
          <div className="flex flex-col gap-3">
            {d.status !== "ACTIVE" ? (
              <Button
                className="self-start"
                loading={busy === "activate"}
                onClick={() =>
                  void mutate(
                    "activate",
                    "details",
                    () =>
                      api.POST("/v1/temples/{templeId}/darshan-types/{typeId}/status", {
                        ...path,
                        body: { status: "ACTIVE" },
                      }),
                    t("sched.activated"),
                  )
                }
              >
                {t("sched.activate")}
              </Button>
            ) : !confirmOff ? (
              <Button variant="secondary" className="self-start" onClick={() => setConfirmOff(true)}>
                {t("sched.deactivate")}
              </Button>
            ) : (
              <div className="flex flex-col gap-3 rounded-md border border-warning/50 bg-warning/10 p-4">
                <p className="text-sm">{t("sched.deactivateWarning")}</p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="danger"
                    loading={busy === "deactivate"}
                    onClick={async () => {
                      const ok = await mutate(
                        "deactivate",
                        "details",
                        () =>
                          api.POST("/v1/temples/{templeId}/darshan-types/{typeId}/status", {
                            ...path,
                            body: { status: "INACTIVE" },
                          }),
                        t("sched.deactivated"),
                      );
                      if (ok) setConfirmOff(false);
                    }}
                  >
                    {t("sched.deactivate")}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmOff(false)}>
                    {t("common.cancel")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
        {errorFor("details")}
      </Card>

      <Panel title={t("sched.windows")} help={t("sched.windowsHelp")}>
        {data.templates.length === 0 ? (
          <p className="text-text-muted">{t("sched.noWindows")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {DAYS.flatMap((day) => data.templates.filter((w) => w.weekday === day)).map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="inline-block w-12 font-medium">{dayName(w.weekday)}</span>
                  {t("sched.windowSummary", {
                    start: w.startTime,
                    end: w.endTime,
                    slot: w.slotMinutes,
                    capacity: w.capacity,
                  })}
                  <span className="block text-sm text-text-muted sm:ml-12">
                    {w.validTo
                      ? t("sched.validityRange", { from: fmtDate(w.validFrom), to: fmtDate(w.validTo) })
                      : t("sched.validity", { from: fmtDate(w.validFrom) })}
                  </span>
                </div>
                {canManage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${t("sched.removeWindow")}: ${dayName(w.weekday)} ${w.startTime}–${w.endTime}`}
                    loading={busy === `tpl-${w.id}`}
                    onClick={() =>
                      void mutate(
                        `tpl-${w.id}`,
                        "windows",
                        () =>
                          api.DELETE("/v1/temples/{templeId}/darshan-types/{typeId}/templates/{templateId}", {
                            params: { path: { templeId, typeId, templateId: w.id } },
                          }),
                        t("sched.windowRemoved"),
                      )
                    }
                  >
                    {t("sched.removeWindow")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {errorFor("windows")}
        {canManage && (
          <WindowForm
            busy={busy === "add-window"}
            issues={error?.section === "windows" ? issues : []}
            onSubmit={(body) =>
              mutate(
                "add-window",
                "windows",
                () => api.POST("/v1/temples/{templeId}/darshan-types/{typeId}/templates", { ...path, body }),
                t("sched.windowAdded"),
              )
            }
          />
        )}
      </Panel>

      <Panel title={t("sched.exceptions")} help={t("sched.exceptionsHelp")}>
        {data.exceptions.length === 0 ? (
          <p className="text-text-muted">{t("sched.noExceptions")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {data.exceptions.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-medium">{fmtDate(x.date)}</span> ·{" "}
                  {x.kind === "CAPACITY"
                    ? t("sched.exceptionSummary.CAPACITY", { percent: x.capacityPercent ?? 100 })
                    : x.kind === "CLOSED"
                      ? t("sched.exceptionSummary.CLOSED")
                      : (x.windows ?? []).map((w) => `${w.startTime}–${w.endTime}`).join(", ")}
                  <span className="block text-sm text-text-muted">{x.reason}</span>
                </div>
                {canManage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${t("sched.removeWindow")}: ${fmtDate(x.date)}`}
                    loading={busy === `exc-${x.id}`}
                    onClick={() =>
                      void mutate(
                        `exc-${x.id}`,
                        "exceptions",
                        () =>
                          api.DELETE(
                            "/v1/temples/{templeId}/darshan-types/{typeId}/exceptions/{exceptionId}",
                            { params: { path: { templeId, typeId, exceptionId: x.id } } },
                          ),
                        t("sched.exceptionRemoved"),
                      )
                    }
                  >
                    {t("sched.removeWindow")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {errorFor("exceptions")}
        {canManage && (
          <ExceptionForm
            busy={busy === "add-exception"}
            issues={error?.section === "exceptions" ? issues : []}
            onSubmit={(body) =>
              mutate(
                "add-exception",
                "exceptions",
                () => api.POST("/v1/temples/{templeId}/darshan-types/{typeId}/exceptions", { ...path, body }),
                t("sched.exceptionAdded"),
              )
            }
          />
        )}
      </Panel>

      <SlotsPanel
        templeId={templeId}
        typeId={typeId}
        canManage={canManage}
        version={data.lastChange ? JSON.stringify(data.lastChange) + d.updatedAt : d.updatedAt}
        onChanged={load}
      />

      <Panel title={t("sched.details")}>
        <DarshanTypeForm
          key={d.updatedAt}
          initial={d}
          submitLabel={t("sched.saveType")}
          busy={busy === "save"}
          disabled={!canManage}
          issues={error?.section === "details" ? issues : []}
          onSubmit={(input) =>
            void mutate(
              "save",
              "details",
              () =>
                api.PUT("/v1/temples/{templeId}/darshan-types/{typeId}", { ...path, body: input as never }),
              t("sched.saved"),
            )
          }
        />
      </Panel>
    </>
  );
}

function WindowForm({
  busy,
  issues,
  onSubmit,
}: {
  busy: boolean;
  issues: FieldIssue[];
  onSubmit: (body: {
    weekdays: number[];
    startTime: string;
    endTime: string;
    slotMinutes: number;
    capacity: number;
    validFrom: string;
    validTo: string | null;
  }) => Promise<boolean>;
}) {
  const [days, setDays] = useState<number[]>([...DAYS]);
  const [startTime, setStart] = useState("06:00");
  const [endTime, setEnd] = useState("12:00");
  const [slotMinutes, setSlot] = useState("30");
  const [capacity, setCapacity] = useState("100");
  const [validFrom, setFrom] = useState(istToday);
  const [validTo, setTo] = useState("");
  const err = (p: string) => issues.find((i) => i.path === p)?.message ?? null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    await onSubmit({
      weekdays: days,
      startTime,
      endTime,
      slotMinutes: Number(slotMinutes),
      capacity: Number(capacity),
      validFrom,
      validTo: validTo || null,
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-md border border-border p-4">
      <h3 className="font-semibold">{t("sched.addWindow")}</h3>
      <fieldset className="min-w-0">
        <legend className="mb-1 text-sm font-medium">{t("sched.field.days")}</legend>
        <div className="flex flex-wrap gap-3">
          {DAYS.map((d) => (
            <label key={d} className="flex min-h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={days.includes(d)}
                onChange={(e) => setDays((x) => (e.target.checked ? [...x, d] : x.filter((y) => y !== d)))}
              />
              {dayName(d)}
            </label>
          ))}
        </div>
        {err("weekdays") && <p className="text-sm text-danger">{err("weekdays")}</p>}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField
          label={t("sched.field.start")}
          type="time"
          value={startTime}
          error={err("startTime")}
          onChange={(e) => setStart(e.target.value)}
        />
        <TextField
          label={t("sched.field.end")}
          type="time"
          value={endTime}
          error={err("endTime")}
          onChange={(e) => setEnd(e.target.value)}
        />
        <TextField
          label={t("sched.field.slotMinutes")}
          type="number"
          min={5}
          max={240}
          value={slotMinutes}
          error={err("slotMinutes")}
          onChange={(e) => setSlot(e.target.value)}
        />
        <TextField
          label={t("sched.field.capacity")}
          type="number"
          min={1}
          value={capacity}
          error={err("capacity")}
          onChange={(e) => setCapacity(e.target.value)}
        />
        <TextField
          label={t("sched.field.validFrom")}
          type="date"
          value={validFrom}
          error={err("validFrom")}
          onChange={(e) => setFrom(e.target.value)}
        />
        <TextField
          label={t("sched.field.validTo")}
          type="date"
          value={validTo}
          error={err("validTo")}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        {t("sched.addWindow")}
      </Button>
    </form>
  );
}

function ExceptionForm({
  busy,
  issues,
  onSubmit,
}: {
  busy: boolean;
  issues: FieldIssue[];
  onSubmit: (body: ScheduleExceptionInput) => Promise<boolean>;
}) {
  const [date, setDate] = useState(istToday);
  const [kind, setKind] = useState<ExceptionKind>("CLOSED");
  const [percent, setPercent] = useState("50");
  const [windows, setWindows] = useState([
    { startTime: "06:00", endTime: "10:00", slotMinutes: "30", capacity: "50" },
  ]);
  const [reason, setReason] = useState("");
  const err = (p: string) => issues.find((i) => i.path === p)?.message ?? null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body: ScheduleExceptionInput = {
      date,
      kind,
      reason,
      ...(kind === "CAPACITY" ? { capacityPercent: Number(percent) } : {}),
      ...(kind === "CUSTOM"
        ? {
            windows: windows.map((w) => ({
              startTime: w.startTime,
              endTime: w.endTime,
              slotMinutes: Number(w.slotMinutes),
              capacity: Number(w.capacity),
            })),
          }
        : {}),
    };
    if (await onSubmit(body)) setReason("");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-md border border-border p-4">
      <h3 className="font-semibold">{t("sched.addException")}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("sched.field.date")}
          type="date"
          min={istToday()}
          value={date}
          error={err("date")}
          onChange={(e) => setDate(e.target.value)}
        />
        <SelectField
          label={t("sched.field.kind")}
          value={kind}
          onChange={(e) => setKind(e.target.value as ExceptionKind)}
        >
          {(["CLOSED", "CAPACITY", "CUSTOM"] as const).map((k) => (
            <option key={k} value={k}>
              {t(`sched.kind.${k}` as MessageKey)}
            </option>
          ))}
        </SelectField>
        {kind === "CAPACITY" && (
          <TextField
            label={t("sched.field.percent")}
            type="number"
            min={1}
            max={300}
            value={percent}
            error={err("capacityPercent")}
            onChange={(e) => setPercent(e.target.value)}
          />
        )}
      </div>
      {kind === "CUSTOM" && (
        <div className="flex flex-col gap-3">
          {windows.map((w, i) => (
            <div key={i} className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-4">
              {(["startTime", "endTime", "slotMinutes", "capacity"] as const).map((f) => (
                <TextField
                  key={f}
                  label={t(
                    (
                      {
                        startTime: "sched.field.start",
                        endTime: "sched.field.end",
                        slotMinutes: "sched.field.slotMinutes",
                        capacity: "sched.field.capacity",
                      } as const
                    )[f],
                  )}
                  type={f.endsWith("Time") ? "time" : "number"}
                  value={w[f]}
                  error={err(`windows.${i}.${f}`)}
                  onChange={(e) =>
                    setWindows((xs) => xs.map((x, j) => (j === i ? { ...x, [f]: e.target.value } : x)))
                  }
                />
              ))}
              {windows.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  onClick={() => setWindows((xs) => xs.filter((_, j) => j !== i))}
                >
                  {t("content.remove")} #{i + 1}
                </Button>
              )}
            </div>
          ))}
          {err("windows") && <p className="text-sm text-danger">{err("windows")}</p>}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={() =>
              setWindows((xs) => [
                ...xs,
                { startTime: "16:00", endTime: "20:00", slotMinutes: "30", capacity: "50" },
              ])
            }
          >
            + {t("sched.addWindow")}
          </Button>
        </div>
      )}
      <TextField
        label={t("sched.field.reason")}
        value={reason}
        maxLength={200}
        required
        error={err("reason")}
        onChange={(e) => setReason(e.target.value)}
      />
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        {t("sched.addException")}
      </Button>
    </form>
  );
}

function SlotsPanel({
  templeId,
  typeId,
  canManage,
  version,
  onChanged,
}: {
  templeId: string;
  typeId: string;
  canManage: boolean;
  version: string;
  onChanged: () => Promise<void>;
}) {
  const [date, setDate] = useState(istToday);
  const [data, setData] = useState<SlotList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: d, error: err } = await api.GET("/v1/temples/{templeId}/slots", {
      params: { path: { templeId }, query: { date, darshanTypeId: typeId } },
    });
    if (d) setData(d);
    else setError(problemMessage(err));
  }, [templeId, typeId, date]);

  useEffect(() => {
    void load();
  }, [load, version]);

  return (
    <Panel title={t("sched.slots")}>
      <div className="max-w-xs">
        <TextField
          label={t("sched.slotsFor")}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      {data && data.items.length === 0 && <p className="text-text-muted">{t("sched.noSlots")}</p>}
      {data && data.items.length > 0 && (
        <div className="relative overflow-x-auto rounded-lg border border-border" tabIndex={0}>
          <table className="w-full min-w-[36rem] text-left text-sm">
            <caption className="sr-only">{`${t("sched.slotsFor")} ${fmtDate(date)}`}</caption>
            <thead className="bg-surface-muted">
              <tr>
                <th scope="col" className="px-3 py-2">
                  {t("sched.col.time")}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t("sched.col.capacity")}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t("sched.col.taken")}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t("sched.col.status")}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id} className="border-t border-border align-top">
                  <th scope="row" className="px-3 py-2 font-medium tabular-nums">
                    {s.localStart}–{s.localEnd}
                  </th>
                  <td className="px-3 py-2 tabular-nums">{s.capacity}</td>
                  <td className="px-3 py-2 tabular-nums">
                    {s.held} / {s.booked}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-col items-start gap-1">
                      <Badge tone={s.status === "OPEN" ? "success" : "neutral"}>
                        {t(`sched.slotStatus.${s.status}` as MessageKey)}
                      </Badge>
                      {s.needsReview && (
                        <>
                          <Badge tone="warning">{t("sched.review")}</Badge>
                          <span className="text-xs text-text-muted">{s.reviewReason}</span>
                          {canManage && (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={busy === s.id}
                              onClick={async () => {
                                setBusy(s.id);
                                setNotice(null);
                                const { error: err } = await api.POST(
                                  "/v1/temples/{templeId}/slots/{slotId}/acknowledge",
                                  { params: { path: { templeId, slotId: s.id } } },
                                );
                                setBusy(null);
                                if (err) setError(problemMessage(err));
                                else {
                                  setNotice(t("sched.acknowledged"));
                                  await Promise.all([load(), onChanged()]);
                                }
                              }}
                            >
                              {t("sched.acknowledge")}
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export default function DarshanTypePage() {
  return (
    <AppShell>
      <DarshanTypeDetail />
    </AppShell>
  );
}
