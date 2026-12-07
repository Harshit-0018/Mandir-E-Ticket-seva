"use client";

import type { WaitlistEntry } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Badge } from "@mds/ui-web";
import Link from "next/link";
import { useEffect, useState } from "react";
import { bookingWhen, peopleLabel } from "@/components/booking-card";
import { api, problemText } from "@/lib/client";
import { useLocale, useLocalePath, useT } from "@/lib/i18n-client";

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

/** The devotee's waitlist entries (R2): position while waiting, a link to finish when places are offered. */
export function WaitlistSection() {
  const t = useT();
  const locale = useLocale();
  const lp = useLocalePath();
  const [items, setItems] = useState<WaitlistEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    void api
      .GET("/v1/me/waitlist")
      .then(({ data }) => setItems(data?.items ?? []))
      .catch(() => setItems([]));
  }, []);

  async function leave(id: string) {
    setBusy(id);
    setError(null);
    try {
      const { data, error: err } = await api.POST("/v1/waitlist/{entryId}/leave", {
        params: { path: { entryId: id } },
      });
      if (data) setItems((xs) => xs?.map((x) => (x.id === id ? data : x)) ?? null);
      else setError(problemText(err, t("web.apiUnavailable")));
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(null);
    }
  }

  if (!items || items.length === 0) return null;
  return (
    <section aria-labelledby="waitlist-heading" className="flex flex-col gap-3">
      <h2 id="waitlist-heading" className="text-xl font-semibold">
        {t("waitlist.title")}
      </h2>
      {error && <Alert tone="error">{error}</Alert>}
      <ul className="flex flex-col gap-3">
        {items.map((e) => (
          <li
            key={e.id}
            className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-surface shadow-card p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={e.status === "OFFERED" ? "warning" : e.status === "BOOKED" ? "success" : "neutral"}
              >
                {t(`waitlist.status.${e.status}` as MessageKey)}
              </Badge>
              {e.slot.temple.bookingMode === "DEMO" && <Badge tone="warning">{t("search.demoBadge")}</Badge>}
            </div>
            <h3 className="text-lg font-semibold">
              {e.slot.darshanType.name} · {e.slot.temple.name}
            </h3>
            <p>{bookingWhen(t, locale, e)}</p>
            <p className="text-sm text-text-muted">
              {peopleLabel(t, e.pax)}
              {e.position !== null && <> · {t("waitlist.position", { n: e.position })}</>}
            </p>
            {e.offer && (
              <p className="font-medium">
                {t("waitlist.offerUntil", { time: timeFmt.format(new Date(e.offer.expiresAt)) })}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              {e.offer && (
                <Link
                  href={lp(`/book?slot=${e.slot.slotId}&hold=${e.offer.holdId}`)}
                  className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-medium text-on-primary hover:brightness-95"
                >
                  {t("waitlist.finish")}
                </Link>
              )}
              {(e.status === "WAITING" || e.status === "OFFERED") && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void leave(e.id)}
                  aria-label={t("waitlist.leaveFor", {
                    what: `${e.slot.darshanType.name}, ${bookingWhen(t, locale, e)}`,
                  })}
                  className="inline-flex min-h-11 items-center rounded-md border border-border px-5 font-medium hover:bg-surface-muted disabled:opacity-60"
                >
                  {t("waitlist.leave")}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
