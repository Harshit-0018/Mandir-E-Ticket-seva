"use client";
import { type JoinRequest, JoinRequestStatus, PartnershipAction, JoinInterest } from "@mds/contracts";
import { formatDate, formatDateTime, isLocale, LOCALE_NAMES } from "@mds/i18n";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SelectField,
  TextField,
  TextAreaField,
} from "@mds/ui-web";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
const statusTone = { NEW: "info", CONTACTED: "warning", ONBOARDED: "success", CLOSED: "neutral" } as const;
const button =
  "min-h-12 rounded-md border border-border px-4 text-sm font-semibold hover:bg-surface-muted disabled:opacity-60";
const istToday = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const finished = (status: JoinRequestStatus) => status === "ONBOARDED" || status === "CLOSED";
function due(r: JoinRequest, today: string) {
  if (finished(r.status)) return "";
  if (!r.followUp) return "unplanned";
  return r.followUp.date < today ? "late" : r.followUp.date === today ? "today" : "upcoming";
}
function Dashboard() {
  const [items, setItems] = useState<JoinRequest[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [today, setToday] = useState("");
  const [stage, setStage] = useState("");
  const [when, setWhen] = useState("");
  const [interest, setInterest] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const dirty = useRef(false);
  useEffect(() => {
    let cancelled = false;
    const timer = setInterval(() => setToday(istToday()), 60000);
    async function load() {
      const records = new Map<string, JoinRequest>();
      try {
        for (let offset = 0; !cancelled; offset += 500) {
          const { data, error: err } = await api.GET("/v1/admin/temple-requests", {
            params: { query: { offset } },
          });
          if (cancelled) return;
          if (!data) {
            setError(problemMessage(err));
            return;
          }
          const before = records.size;
          for (const row of data.items) records.set(row.id, row);
          if (data.items.length < 500) break;
          if (records.size === before) throw Error("Paging failed");
        }
        if (!cancelled) {
          setItems([...records.values()]);
          setToday(istToday());
        }
      } catch {
        if (!cancelled) setError(t("common.networkError"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [refresh]);
  function leave() {
    if (saving || (dirty.current && !window.confirm(t("partners.discard")))) return false;
    dirty.current = false;
    setOpen("");
    setSaved("");
    return true;
  }
  function filters(status = "", schedule = "") {
    if (!leave()) return;
    setStage(status);
    setWhen(schedule);
    setInterest("");
    setQuery("");
  }
  const isDue = (r: JoinRequest) => !!r.followUp && r.followUp.date <= today;
  const priority = (r: JoinRequest) => (isDue(r) ? 0 : r.status === "NEW" ? 1 : finished(r.status) ? 3 : 2);
  const visible = items
    .filter(
      (r) =>
        (!stage || stage === r.status) &&
        (!when || (when === "due" ? isDue(r) : due(r, today) === when)) &&
        (!interest || r.interests.some((i) => i === interest)) &&
        [r.templeName, r.city, r.state].some((v) => v.toLowerCase().includes(query.trim().toLowerCase())),
    )
    .sort(
      (a, b) =>
        priority(a) - priority(b) || (a.followUp?.date ?? "9999").localeCompare(b.followUp?.date ?? "9999"),
    );
  const metrics = [
    { label: t("partners.total"), value: items.length, status: "", schedule: "" },
    {
      label: t("pilot.requestStatus.NEW"),
      value: items.filter((r) => r.status === "NEW").length,
      status: "NEW",
      schedule: "",
    },
    { label: t("partners.due"), value: items.filter(isDue).length, status: "", schedule: "due" },
    {
      label: t("pilot.requestStatus.ONBOARDED"),
      value: items.filter((r) => r.status === "ONBOARDED").length,
      status: "ONBOARDED",
      schedule: "",
    },
  ];
  return (
    <>
      <PageHeader title={t("partners.title")} help={t("partners.help")} helpLabel={t("console.howItWorks")} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-muted">{today && formatDate(today) + " · IST"}</p>
        <button
          className={button}
          disabled={loading || saving}
          onClick={() => {
            if (leave()) {
              setError("");
              setLoading(true);
              setRefresh((x) => x + 1);
            }
          }}
        >
          {t("partners.refresh")}
        </button>
      </div>
      {error ? (
        <Alert tone="error">{error}</Alert>
      ) : loading ? (
        <div role="status" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <span className="sr-only">{t("common.loading")}</span>
          {metrics.map((m) => (
            <div key={m.label} className="h-28 rounded-lg bg-surface-muted motion-safe:animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {metrics.map((m) => (
              <button
                key={m.label}
                disabled={saving}
                aria-pressed={stage === m.status && when === m.schedule && !interest && !query}
                onClick={() => filters(m.status, m.schedule)}
                className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-surface p-4 text-left shadow-sm hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/10 sm:p-5"
              >
                <span className="text-sm font-medium">{m.label}</span>
                <span className="font-serif text-4xl tabular-nums text-primary">{m.value}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <TextField
              type="search"
              label={t("partners.search")}
              value={query}
              onChange={(e) => {
                if (leave()) setQuery(e.target.value);
              }}
            />
            <SelectField
              label={t("pilot.requests.filter")}
              value={stage}
              onChange={(e) => {
                if (leave()) setStage(e.target.value);
              }}
            >
              <option value="">{t("pilot.requests.all")}</option>
              {JoinRequestStatus.options.map((x) => (
                <option key={x} value={x}>
                  {t(`pilot.requestStatus.${x}`)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t("partners.schedule")}
              value={when}
              onChange={(e) => {
                if (leave()) setWhen(e.target.value);
              }}
            >
              <option value="">{t("pilot.requests.all")}</option>
              {(["due", "late", "today", "upcoming", "unplanned"] as const).map((x) => (
                <option key={x} value={x}>
                  {t(`partners.${x}`)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t("pilot.requests.interests")}
              value={interest}
              onChange={(e) => {
                if (leave()) setInterest(e.target.value);
              }}
            >
              <option value="">{t("pilot.requests.all")}</option>
              {JoinInterest.options.map((x) => (
                <option key={x} value={x}>
                  {t(`pilot.interest.${x}`)}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="my-3 flex min-h-12 flex-wrap items-center justify-between gap-2 text-sm">
            <p aria-live="polite">
              {t("partners.results")} · {visible.length}
            </p>
            {(query || stage || interest || when) && (
              <button className={button} onClick={() => filters()}>
                {t("partners.clear")}
              </button>
            )}
          </div>
          {saved && !visible.some((x) => x.id === saved) && (
            <Alert tone="success">{t("pilot.requests.saved")}</Alert>
          )}
          {!visible.length ? (
            <EmptyState>{t("pilot.requests.empty")}</EmptyState>
          ) : (
            <ul className="grid gap-3">
              {visible.map((r) => {
                const active = open === r.id;
                const timing = due(r, today);
                return (
                  <li key={r.id} className="min-w-0">
                    <Card className="min-w-0 [overflow-wrap:anywhere]">
                      <div className="grid items-center gap-3 lg:grid-cols-[1.5fr_1fr_1fr_auto]">
                        <div>
                          <h2 className="text-lg font-semibold">{r.templeName}</h2>
                          <p className="text-sm text-text-muted">
                            {r.city}, {r.state}
                          </p>
                        </div>
                        <div>
                          <Badge tone={statusTone[r.status]}>{t(`pilot.requestStatus.${r.status}`)}</Badge>
                          <p className="mt-2 text-sm">
                            {r.interests.map((i) => t(`pilot.interest.${i}`)).join(", ")}
                          </p>
                        </div>
                        <div className="text-sm">
                          {r.followUp && timing ? (
                            <>
                              <Badge tone={isDue(r) ? "warning" : "info"}>{t(`partners.${timing}`)}</Badge>
                              <p className="mt-2">
                                {t(`partners.${r.followUp.action}`)} · {formatDate(r.followUp.date)}
                              </p>
                            </>
                          ) : (
                            <span className="text-text-muted">
                              {finished(r.status) ? formatDate(r.updatedAt) : t("partners.unplanned")}
                            </span>
                          )}
                        </div>
                        <button
                          disabled={saving}
                          className={button}
                          aria-label={t("partners.manage") + " " + r.templeName}
                          aria-expanded={active}
                          onClick={() => {
                            if (leave() && !active) setOpen(r.id);
                          }}
                        >
                          {t("partners.manage")} <span aria-hidden="true">{active ? "−" : "+"}</span>
                        </button>
                      </div>
                      {active && (
                        <Editor
                          key={r.updatedAt}
                          r={r}
                          saved={saved === r.id}
                          change={() => {
                            dirty.current = true;
                            setSaved("");
                          }}
                          saving={saving}
                          setSaving={setSaving}
                          update={(data) => {
                            dirty.current = false;
                            setSaved(data.id);
                            if (
                              (stage && stage !== data.status) ||
                              (when && (when === "due" ? !isDue(data) : due(data, today) !== when))
                            )
                              setOpen("");
                            setItems((old) => old.map((x) => (x.id === data.id ? data : x)));
                          }}
                        />
                      )}
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function Editor({
  r,
  saved,
  change,
  saving,
  setSaving,
  update,
}: {
  r: JoinRequest;
  saved: boolean;
  change: () => void;
  saving: boolean;
  setSaving: (v: boolean) => void;
  update: (v: JoinRequest) => void;
}) {
  const [status, setStatus] = useState(r.status);
  const [note, setNote] = useState(r.staffNote ?? "");
  const [action, setAction] = useState<PartnershipAction | "">(r.followUp?.action ?? "");
  const [date, setDate] = useState(r.followUp?.date ?? "");
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");
  const isFinished = finished(status);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const {
        data,
        error: err,
        response,
      } = await api.PATCH("/v1/admin/temple-requests/{id}", {
        params: { path: { id: r.id } },
        body: {
          status,
          staffNote: note.trim() || null,
          expectedUpdatedAt: r.updatedAt,
          completed,
          followUp: !isFinished && action ? { action, date } : null,
        },
      });
      if (data) update(data);
      else setError(response.status === 409 ? t("partners.conflict") : problemMessage(err));
    } catch {
      setError(t("common.networkError"));
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="mt-5 grid gap-6 border-t border-border pt-5 lg:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <p className="font-semibold">
          {t("pilot.requests.contact", { name: r.contactName, role: r.contactRole })}
        </p>
        <div className="flex flex-wrap gap-x-4 text-sm">
          <a href={`mailto:${r.email}`} className="inline-flex min-h-12 items-center underline">
            {r.email.slice(0, 1)}***@{r.email.split("@")[1]}
          </a>
          {r.phone && (
            <a
              href={`tel:${r.phone.replace(/[^+\d]/g, "")}`}
              className="inline-flex min-h-12 items-center underline"
            >
              ***{r.phone.replace(/\D/g, "").slice(-3)}
            </a>
          )}
        </div>
        <p className="text-sm text-text-muted">
          {t("pilot.requests.received", { date: formatDateTime(r.createdAt) })} ·{" "}
          {t("pilot.requests.language", { lang: isLocale(r.locale) ? LOCALE_NAMES[r.locale] : r.locale })}
        </p>
        {r.message && (
          <p className="whitespace-pre-line rounded-md bg-surface-muted p-4 text-sm">{r.message}</p>
        )}
        {!!r.activity.length && (
          <details open>
            <summary className="min-h-12 cursor-pointer py-3 font-semibold">{t("partners.timeline")}</summary>
            <div
              className="max-h-64 space-y-3 overflow-auto border-l border-border pl-4 text-sm"
              tabIndex={0}
            >
              {r.activity.map((x) => (
                <div key={x.at}>
                  <p className="text-xs text-text-muted">{formatDateTime(x.at)}</p>
                  <p>
                    {t(`pilot.requestStatus.${x.status}`)}
                    {x.completed && " · " + t("partners.completed") + " · " + t(`partners.${x.completed}`)}
                  </p>
                  {x.scheduled && (
                    <p>
                      {t(`partners.${x.scheduled.action}`)} · {formatDate(x.scheduled.date)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
      <form
        onSubmit={save}
        onChange={() => {
          change();
          setError("");
        }}
      >
        <fieldset className="grid min-w-0 gap-4" disabled={saving}>
          <SelectField
            label={t("pilot.requests.status")}
            value={status}
            onChange={(e) => setStatus(JoinRequestStatus.parse(e.target.value))}
          >
            {JoinRequestStatus.options.map((x) => (
              <option key={x} value={x}>
                {t(`pilot.requestStatus.${x}`)}
              </option>
            ))}
          </SelectField>
          <TextAreaField
            label={t("pilot.requests.note")}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {r.followUp && (
            <label className="flex min-h-12 items-center gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={completed}
                onChange={(e) => {
                  setCompleted(e.target.checked);
                  setAction(e.target.checked ? "" : r.followUp!.action);
                  setDate(e.target.checked ? "" : r.followUp!.date);
                }}
              />
              {t("partners.complete")}
            </label>
          )}
          {isFinished ? (
            <p className="text-sm text-text-muted">{t("partners.finish")}</p>
          ) : (
            <>
              <SelectField
                label={t("partners.next")}
                value={action}
                onChange={(e) => setAction(e.target.value ? PartnershipAction.parse(e.target.value) : "")}
              >
                <option value="">{t("partners.unplanned")}</option>
                {PartnershipAction.options.map((x) => (
                  <option key={x} value={x}>
                    {t(`partners.${x}`)}
                  </option>
                ))}
              </SelectField>
              {action && (
                <TextField
                  type="date"
                  required
                  label={t("partners.date")}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              )}
            </>
          )}
          {error && <Alert tone="error">{error}</Alert>}
          {saved && <Alert tone="success">{t("pilot.requests.saved")}</Alert>}
          <Button type="submit" loading={saving}>
            {t("pilot.requests.save")}
          </Button>
        </fieldset>
      </form>
    </div>
  );
}

export default function TempleRequestsPage() {
  return (
    <AppShell>
      <Dashboard />
    </AppShell>
  );
}
