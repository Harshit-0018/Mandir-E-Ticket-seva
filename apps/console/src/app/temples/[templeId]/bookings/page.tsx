"use client";

import type { TempleBooking, TempleBookingList } from "@mds/contracts";
import { formatRupees, type MessageKey } from "@mds/i18n";
import { Alert, Button, cx, EmptyState, PageHeader, Spinner } from "@mds/ui-web";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { formatDateTime } from "@/components/crowd-values";
import { api } from "@/lib/api";
import {
  BOOKINGS_PAGE_SIZE,
  bookingsCsv,
  type BookingFilter,
  filterBookings,
  type SortKey,
  sortBookings,
  statusGroup,
  summarise,
} from "@/lib/bookings-view";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const dayFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
/** "2026-12-16" → "Wed, 16 Dec 2026" (the temple's own date). */
const formatDate = (d: string) => dayFormat.format(new Date(`${d}T12:00:00+05:30`));

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

const STATUS_STYLE: Record<ReturnType<typeof statusGroup>, string> = {
  confirmed: "text-success before:bg-success",
  cancelled: "text-text-muted before:bg-text-muted",
  noShow: "text-warning before:bg-warning",
};

/** Status in words with a matching dot (never colour alone). */
function StatusPill({ status }: { status: TempleBooking["status"] }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap before:size-2 before:rounded-full",
        STATUS_STYLE[statusGroup(status)],
      )}
    >
      {t(`bookings.status.${status}` as MessageKey)}
    </span>
  );
}

const control =
  "min-h-10 rounded-md border border-border bg-surface px-3 text-sm text-text focus:border-primary focus:outline-none";

function Bookings() {
  const { templeId } = useParams<{ templeId: string }>();
  const [date, setDate] = useState(istToday);
  const [data, setData] = useState<TempleBookingList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<BookingFilter>({ status: "all", search: "", darshan: "", slot: "" });
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "slot", dir: 1 });
  const [page, setPage] = useState(0);
  const [openRef, setOpenRef] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data: d, error: err } = await api.GET("/v1/temples/{templeId}/bookings", {
      params: { path: { templeId }, query: { date } },
    });
    setLoading(false);
    if (d) setData(d);
    else setError(problemMessage(err));
  }, [templeId, date]);

  useEffect(() => {
    void load();
  }, [load]);

  const items = useMemo(() => data?.items ?? [], [data]);
  const summary = useMemo(() => summarise(items), [items]);
  const darshans = useMemo(() => [...new Set(items.map((b) => b.darshanTypeName))].sort(), [items]);
  const slots = useMemo(
    () => [...new Set(items.map((b) => `${b.localStart}–${b.localEnd}`))].sort(),
    [items],
  );
  const shown = useMemo(
    () => sortBookings(filterBookings(items, filter), sort.key, sort.dir),
    [items, filter, sort],
  );
  const pages = Math.max(1, Math.ceil(shown.length / BOOKINGS_PAGE_SIZE));
  const pageNo = Math.min(page, pages - 1);
  const rows = shown.slice(pageNo * BOOKINGS_PAGE_SIZE, (pageNo + 1) * BOOKINGS_PAGE_SIZE);
  const open = items.find((b) => b.ref === openRef) ?? null;
  const filtered =
    filter.search !== "" || filter.darshan !== "" || filter.slot !== "" || filter.status !== "all";

  const update = (f: Partial<BookingFilter>) => {
    setFilter((x) => ({ ...x, ...f }));
    setPage(0);
  };

  function exportCsv() {
    const blob = new Blob([bookingsCsv(date, shown, (s) => t(`bookings.status.${s}` as MessageKey))], {
      type: "text/csv;charset=utf-8",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `bookings-${date}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const tabs = [
    { key: "all", label: t("tbook.tab.all"), n: summary.total },
    { key: "confirmed", label: t("tbook.tab.confirmed"), n: summary.confirmed },
    { key: "cancelled", label: t("tbook.tab.cancelled"), n: summary.cancelled },
    { key: "noShow", label: t("tbook.tab.noShow"), n: summary.noShow },
  ] as const;

  function SortHeader({ k, label }: { k: SortKey; label: string }) {
    const active = sort.key === k;
    return (
      <th
        scope="col"
        aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
        className="px-3 py-2.5"
      >
        <button
          type="button"
          className="inline-flex items-center gap-1 uppercase hover:text-text"
          onClick={() => setSort({ key: k, dir: active ? (sort.dir === 1 ? -1 : 1) : 1 })}
        >
          {label}
          <span aria-hidden="true" className={cx("text-[0.65rem]", !active && "opacity-30")}>
            {active && sort.dir === -1 ? "▼" : "▲"}
          </span>
        </button>
      </th>
    );
  }

  return (
    <>
      <PageHeader
        title={t("tbook.title")}
        help={t("tbook.subtitle")}
        helpLabel={t("console.howItWorks")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
              {t("ops.refresh")}
            </Button>
            {data && items.length > 0 && (
              <Button variant="secondary" size="sm" onClick={exportCsv}>
                {t("tbook.export")}
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("tbook.date")}
          <input
            type="date"
            className={control}
            value={date}
            required
            onChange={(e) => {
              if (!e.target.value) return;
              setDate(e.target.value);
              setPage(0);
              setOpenRef(null);
            }}
          />
        </label>
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-medium sm:max-w-72">
          {t("tbook.searchLabel")}
          <input
            type="search"
            className={control}
            value={filter.search}
            maxLength={20}
            placeholder={t("tbook.searchPlaceholder")}
            onChange={(e) => update({ search: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("tbook.col.darshan")}
          <select
            className={control}
            value={filter.darshan}
            onChange={(e) => update({ darshan: e.target.value })}
          >
            <option value="">{t("tbook.anyDarshan")}</option>
            {darshans.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("tbook.col.time")}
          <select className={control} value={filter.slot} onChange={(e) => update({ slot: e.target.value })}>
            <option value="">{t("tbook.anySlot")}</option>
            {slots.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        {filtered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => update({ status: "all", search: "", darshan: "", slot: "" })}
          >
            {t("tbook.clear")}
          </Button>
        )}
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {!data && !error && <Spinner label={t("common.loading")} />}
      {data && (
        <>
          <dl
            aria-label={t("tbook.summary")}
            aria-live="polite"
            className="grid grid-cols-2 overflow-hidden rounded-lg border border-border bg-surface sm:grid-cols-3 xl:grid-cols-6"
          >
            {(
              [
                ["tbook.sum.total", summary.total],
                ["tbook.sum.confirmed", summary.confirmed],
                ["tbook.sum.people", summary.people],
                ["tbook.sum.entered", summary.entered],
                ["tbook.sum.cancelled", summary.cancelled],
                ["tbook.sum.noShow", summary.noShow],
              ] as const
            ).map(([k, v]) => (
              <div
                key={k}
                className="flex flex-col gap-0.5 border-border px-4 py-3 not-first:border-l max-sm:even:border-l max-sm:[&:nth-child(odd)]:border-l-0"
              >
                <dt className="text-xs font-medium text-text-muted">{t(k)}</dt>
                <dd className="text-xl font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
            <div
              role="group"
              aria-label={t("tbook.statusFilter")}
              className="flex gap-1 overflow-x-auto border-b border-border px-2 pt-2"
            >
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={filter.status === tab.key}
                  onClick={() => update({ status: tab.key })}
                  className={cx(
                    "-mb-px inline-flex min-h-10 items-center gap-2 border-b-2 px-3 text-sm font-semibold whitespace-nowrap",
                    filter.status === tab.key
                      ? "border-primary text-text"
                      : "border-transparent text-text-muted hover:text-text",
                  )}
                >
                  {tab.label}
                  <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs tabular-nums">
                    {tab.n}
                  </span>
                </button>
              ))}
            </div>

            {items.length === 0 ? (
              <div className="p-4">
                <EmptyState title={t("tbook.emptyTitle")}>{t("tbook.emptyHelp")}</EmptyState>
              </div>
            ) : shown.length === 0 ? (
              <div className="p-4">
                <EmptyState title={t("tbook.noMatchTitle")}>{t("tbook.noMatch")}</EmptyState>
              </div>
            ) : (
              <div className="relative overflow-x-auto" tabIndex={0} aria-label={t("tbook.title")}>
                <table className="w-full min-w-[52rem] text-left text-sm">
                  <caption className="sr-only">{`${t("tbook.title")} ${data.date}`}</caption>
                  <thead className="bg-surface-muted/60">
                    <tr>
                      <SortHeader k="slot" label={t("tbook.col.time")} />
                      <th scope="col" className="px-3 py-2.5">
                        {t("tbook.col.ref")}
                      </th>
                      <SortHeader k="darshan" label={t("tbook.col.darshan")} />
                      <SortHeader k="people" label={t("tbook.col.people")} />
                      <th scope="col" className="px-3 py-2.5">
                        {t("tbook.col.entered")}
                      </th>
                      <th scope="col" className="px-3 py-2.5">
                        {t("tbook.col.paid")}
                      </th>
                      <th scope="col" className="px-3 py-2.5">
                        {t("tbook.col.status")}
                      </th>
                      <SortHeader k="booked" label={t("tbook.col.booked")} />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((b) => (
                      <tr
                        key={b.ref}
                        className={cx("cursor-pointer", openRef === b.ref && "bg-primary/8")}
                        onClick={() => setOpenRef(b.ref)}
                      >
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                          {b.localStart}–{b.localEnd}
                        </td>
                        <th scope="row" className="px-3 py-2.5">
                          <button
                            type="button"
                            className="font-mono font-semibold text-primary underline-offset-4 hover:underline"
                            aria-label={t("tbook.openDetails", { ref: b.ref })}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenRef(b.ref);
                            }}
                          >
                            {b.ref}
                          </button>
                        </th>
                        <td className="px-3 py-2.5">{b.darshanTypeName}</td>
                        <td className="px-3 py-2.5 tabular-nums">{b.pax}</td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {b.admitted}/{b.pax}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {b.amountPaise > 0 ? formatRupees(b.amountPaise) : t("tbook.free")}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusPill status={b.status} />
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-text-muted tabular-nums">
                          {formatDateTime(b.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {shown.length > 0 && (
              <nav
                aria-label={t("tbook.pagination")}
                className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-sm"
              >
                <span className="text-text-muted" aria-live="polite">
                  {t("tbook.showing", {
                    from: pageNo * BOOKINGS_PAGE_SIZE + 1,
                    to: pageNo * BOOKINGS_PAGE_SIZE + rows.length,
                    total: shown.length,
                  })}
                </span>
                {pages > 1 && (
                  <span className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={pageNo === 0}
                      onClick={() => setPage(pageNo - 1)}
                    >
                      {t("tbook.prev")}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={pageNo >= pages - 1}
                      onClick={() => setPage(pageNo + 1)}
                    >
                      {t("tbook.next")}
                    </Button>
                  </span>
                )}
              </nav>
            )}
          </div>
        </>
      )}
      {open && <BookingPanel booking={open} date={date} onClose={() => setOpenRef(null)} />}
    </>
  );
}

/** One booking in a side panel: who is coming, what was paid and what has happened so far. */
function BookingPanel({
  booking: b,
  date,
  onClose,
}: {
  booking: TempleBooking;
  date: string;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [b.ref, onClose]);
  const group = statusGroup(b.status);
  const pct = b.pax > 0 ? Math.round((b.admitted / b.pax) * 100) : 0;
  const events: { when?: string; text: string }[] = [
    { when: formatDateTime(b.createdAt), text: t("tbook.ev.booked", { pax: b.pax }) },
  ];
  if (b.admitted > 0) events.push({ text: t("tbook.ev.entered", { admitted: b.admitted, pax: b.pax }) });
  if (group === "cancelled") events.push({ text: t(`bookings.status.${b.status}` as MessageKey) });
  if (group === "noShow") events.push({ text: t("tbook.ev.noShow") });

  return (
    <>
      <div aria-hidden="true" className="animate-fade fixed inset-0 z-40 bg-black/40" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-panel-title"
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col overflow-y-auto border-l border-border bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex flex-col gap-1">
            <p className="text-xs font-semibold tracking-[0.12em] text-text-muted uppercase">
              {t("tbook.panelTitle")}
            </p>
            <h2 id="booking-panel-title" className="font-mono text-2xl font-semibold">
              {b.ref}
            </h2>
            <StatusPill status={b.status} />
          </div>
          <button
            ref={close}
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="inline-flex size-10 items-center justify-center rounded-md text-text-muted hover:bg-surface-muted hover:text-text"
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-border px-5 py-4 text-sm">
          <div>
            <dt className="text-text-muted">{t("tbook.date")}</dt>
            <dd className="font-medium">{formatDate(date)}</dd>
          </div>
          <div>
            <dt className="text-text-muted">{t("tbook.col.time")}</dt>
            <dd className="font-medium tabular-nums">
              {b.localStart}–{b.localEnd}
            </dd>
          </div>
          <div>
            <dt className="text-text-muted">{t("tbook.col.darshan")}</dt>
            <dd className="font-medium">{b.darshanTypeName}</dd>
          </div>
          <div>
            <dt className="text-text-muted">{t("tbook.col.paid")}</dt>
            <dd className="font-medium tabular-nums">
              {b.amountPaise > 0 ? formatRupees(b.amountPaise) : t("tbook.free")}
            </dd>
          </div>
        </dl>

        <section className="flex flex-col gap-2 border-b border-border px-5 py-4">
          <h3 className="text-sm font-semibold">{t("tbook.entry")}</h3>
          <p className="text-sm">{t("tbook.enteredOf", { admitted: b.admitted, pax: b.pax })}</p>
          <div
            role="meter"
            aria-label={t("tbook.enteredOf", { admitted: b.admitted, pax: b.pax })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="h-2 overflow-hidden rounded-full bg-surface-muted"
          >
            <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
          </div>
        </section>

        <section className="flex flex-col gap-2 border-b border-border px-5 py-4">
          <h3 className="text-sm font-semibold">{t("tbook.attendees", { count: b.attendees.length })}</h3>
          <ul className="flex flex-col divide-y divide-border text-sm">
            {b.attendees.map((a, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2">
                <span className="font-medium">{a.displayName}</span>
                <span className="text-text-muted">{t(`book.age.${a.ageBand}` as MessageKey)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-3 px-5 py-4">
          <h3 className="text-sm font-semibold">{t("tbook.activity")}</h3>
          <ol className="flex flex-col gap-3 border-l border-border pl-4 text-sm">
            {events.map((e, i) => (
              <li key={i} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-primary"
                />
                <p className="font-medium">{e.text}</p>
                {e.when && <p className="text-xs text-text-muted">{e.when}</p>}
              </li>
            ))}
          </ol>
          <p className="text-xs text-text-muted">{t("tbook.activityNote")}</p>
        </section>
      </aside>
    </>
  );
}

export default function TempleBookingsPage() {
  return (
    <AppShell>
      <Bookings />
    </AppShell>
  );
}
