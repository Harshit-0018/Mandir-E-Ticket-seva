"use client";

import { REPORT_MAX_DAYS, type TempleReport } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Badge, Button, PageHeader, Spinner, TextField, EmptyState } from "@mds/ui-web";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api, API_URL } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const DAY = 86_400_000;
const istDate = (offsetDays = 0) =>
  new Date(Date.now() + 330 * 60_000 + offsetDays * DAY).toISOString().slice(0, 10);
const COLS = [
  "slots",
  "capacity",
  "bookings",
  "booked",
  "cancelled",
  "admitted",
  "noShows",
  "fill",
  "crowdReports",
  "avgWait",
] as const;
type Row = TempleReport["totals"];

function cells(r: Row): Record<(typeof COLS)[number], string> {
  return {
    slots: String(r.slots),
    capacity: String(r.capacity),
    bookings: String(r.bookings),
    booked: String(r.bookedPax),
    cancelled: String(r.cancelled),
    admitted: String(r.admitted),
    noShows: String(r.noShows),
    fill: r.capacity ? `${Math.round((r.bookedPax / r.capacity) * 100)}%` : "—",
    crowdReports: String(r.crowdReports),
    avgWait:
      r.avgReportedWaitMinutes === null ? "—" : t("reports.minutes", { minutes: r.avgReportedWaitMinutes }),
  };
}

function Reports() {
  const { templeId } = useParams<{ templeId: string }>();
  const [from, setFrom] = useState(() => istDate(-29));
  // Default: the last 30 days and the next 14, so upcoming bookings show too.
  const [to, setTo] = useState(() => istDate(14));
  const [query, setQuery] = useState({ from: istDate(-29), to: istDate(14) });
  const [report, setReport] = useState<TempleReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await api.GET("/v1/temples/{templeId}/reports/daily", {
      params: { path: { templeId }, query: { from: query.from, to: query.to } },
    });
    setLoading(false);
    if (data) setReport(data as TempleReport);
    else setError(problemMessage(err));
  }, [templeId, query]);

  useEffect(() => {
    void load();
  }, [load]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const days = (Date.parse(to) - Date.parse(from)) / DAY + 1;
    if (!(days >= 1 && days <= REPORT_MAX_DAYS)) {
      setError(t("reports.rangeTooLong"));
      return;
    }
    setQuery({ from, to });
  }

  async function downloadCsv() {
    setDownloading(true);
    try {
      const qs = new URLSearchParams({ from: query.from, to: query.to, format: "csv" });
      const res = await fetch(`${API_URL}/v1/temples/${templeId}/reports/daily?${qs}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `report-${query.from}-to-${query.to}.csv`;
      document.body.append(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError(t("common.networkError"));
    } finally {
      setDownloading(false);
    }
  }

  const active = report?.rows.filter((r) => r.slots || r.bookings || r.cancelled || r.crowdReports) ?? [];

  return (
    <>
      <PageHeader
        title={t("reports.title")}
        help={t("reports.subtitle")}
        helpLabel={t("console.howItWorks")}
      />
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <TextField
            label={t("reports.from")}
            type="date"
            value={from}
            required
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div className="w-44">
          <TextField
            label={t("reports.to")}
            type="date"
            value={to}
            required
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <Button type="submit" loading={loading}>
          {t("reports.show")}
        </Button>
        {report && (
          <Button type="button" variant="secondary" loading={downloading} onClick={downloadCsv}>
            {t("reports.download")}
          </Button>
        )}
      </form>
      {error && <Alert tone="error">{error}</Alert>}
      {!report && !error && <Spinner label={t("common.loading")} />}
      {report && report.crowdDataClass === "SIMULATED" && (
        <Alert tone="info">{t("reports.simulatedNote")}</Alert>
      )}
      {report &&
        (active.length === 0 ? (
          <EmptyState title={t("reports.emptyTitle")}>{t("reports.emptyHelp")}</EmptyState>
        ) : (
          <div
            className="relative overflow-x-auto rounded-lg border border-border"
            tabIndex={0}
            role="group"
            aria-label={t("reports.title")}
          >
            <table className="w-full min-w-[56rem] text-left text-sm">
              <caption className="sr-only">{`${t("reports.title")} ${report.from} – ${report.to}`}</caption>
              <thead className="bg-surface-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">
                    {t("reports.col.date")}
                  </th>
                  {COLS.map((c) => (
                    <th key={c} scope="col" className="px-3 py-2 text-right">
                      {t(`reports.col.${c}` as MessageKey)}
                      {(c === "crowdReports" || c === "avgWait") && report.crowdDataClass && (
                        <span className="ml-1 align-middle">
                          <Badge tone={report.crowdDataClass === "SIMULATED" ? "warning" : "success"}>
                            {t(`crowd.class.${report.crowdDataClass}` as MessageKey)}
                          </Badge>
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {active.map((r) => {
                  const c = cells(r);
                  return (
                    <tr key={r.date} className="border-t border-border">
                      <th scope="row" className="px-3 py-2 font-medium tabular-nums">
                        {r.date}
                      </th>
                      {COLS.map((k) => (
                        <td key={k} className="px-3 py-2 text-right tabular-nums">
                          {c[k]}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-border bg-surface-muted font-semibold">
                <tr>
                  <th scope="row" className="px-3 py-2">
                    {t("reports.totals")}
                  </th>
                  {COLS.map((k) => (
                    <td key={k} className="px-3 py-2 text-right tabular-nums">
                      {cells(report.totals)[k]}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        ))}
    </>
  );
}

export default function TempleReportsPage() {
  return (
    <AppShell>
      <Reports />
    </AppShell>
  );
}
