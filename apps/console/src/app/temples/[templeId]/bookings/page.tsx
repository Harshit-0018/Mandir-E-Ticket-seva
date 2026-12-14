"use client";

import type { TempleBookingList } from "@mds/contracts";
import { formatRupees, type MessageKey } from "@mds/i18n";
import { Alert, Badge, Button, PageHeader, Spinner, TextField, EmptyState } from "@mds/ui-web";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

function Bookings() {
  const { templeId } = useParams<{ templeId: string }>();
  const [date, setDate] = useState(istToday);
  const [ref, setRef] = useState("");
  const [query, setQuery] = useState({ date: istToday(), ref: "" });
  const [data, setData] = useState<TempleBookingList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data: d, error: err } = await api.GET("/v1/temples/{templeId}/bookings", {
      params: { path: { templeId }, query: { date: query.date, ...(query.ref ? { ref: query.ref } : {}) } },
    });
    setLoading(false);
    if (d) setData(d);
    else setError(problemMessage(err));
  }, [templeId, query]);

  useEffect(() => {
    void load();
  }, [load]);

  function submit(e: FormEvent) {
    e.preventDefault();
    setQuery({ date, ref: ref.trim() });
  }

  return (
    <>
      <PageHeader title={t("tbook.title")} help={t("tbook.subtitle")} helpLabel={t("console.howItWorks")} />
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <TextField
            label={t("tbook.date")}
            type="date"
            value={date}
            required
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div className="w-64">
          <TextField
            label={t("tbook.ref")}
            value={ref}
            maxLength={10}
            onChange={(e) => setRef(e.target.value.toUpperCase())}
          />
        </div>
        <Button type="submit" loading={loading}>
          {t("tbook.search")}
        </Button>
      </form>
      {error && <Alert tone="error">{error}</Alert>}
      {!data && !error && <Spinner label={t("common.loading")} />}
      {data && (
        <>
          <p className="font-medium" aria-live="polite">
            {t("tbook.totals", { bookings: data.totals.bookings, pax: data.totals.confirmedPax })} ·{" "}
            {t("tbook.totalsEntered", { admitted: data.totals.admitted })}
          </p>
          {data.items.length === 0 ? (
            <EmptyState title={t("tbook.emptyTitle")}>{t("tbook.emptyHelp")}</EmptyState>
          ) : (
            <div className="relative overflow-x-auto rounded-lg border border-border" tabIndex={0}>
              <table className="w-full min-w-[44rem] text-left text-sm">
                <caption className="sr-only">{`${t("tbook.title")} ${data.date}`}</caption>
                <thead className="bg-surface-muted">
                  <tr>
                    {(["time", "ref", "darshan", "people", "entered", "paid", "status"] as const).map((c) => (
                      <th key={c} scope="col" className="px-3 py-2">
                        {t(`tbook.col.${c}` as MessageKey)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((b) => (
                    <tr key={b.ref} className="border-t border-border align-top">
                      <td className="px-3 py-2 tabular-nums">
                        {b.localStart}–{b.localEnd}
                      </td>
                      <th scope="row" className="px-3 py-2 font-mono font-medium">
                        {b.ref}
                      </th>
                      <td className="px-3 py-2">{b.darshanTypeName}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium">{b.pax}</span>
                        <ul className="text-text-muted">
                          {b.attendees.map((a, i) => (
                            <li key={i}>
                              {a.displayName} ({t(`book.age.${a.ageBand}` as MessageKey)})
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {b.admitted}/{b.pax}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {b.amountPaise > 0 ? formatRupees(b.amountPaise) : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={b.status === "CONFIRMED" ? "success" : "neutral"}>
                          {t(`bookings.status.${b.status}` as MessageKey)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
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
