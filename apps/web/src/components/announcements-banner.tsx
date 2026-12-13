"use client";

import type { MessageKey } from "@mds/i18n";
import { formatDateTime } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n-client";
import { useTempleLive } from "./temple-live";

const TONE = {
  INFO: "border-border bg-surface-muted",
  ADVISORY: "border-warning/50 bg-warning/10",
  URGENT: "border-danger/50 bg-danger/10",
} as const;

/** Emergency notice (ADR-049), temple announcements and a temple-wide booking pause, live. Severity is written out, not only coloured. */
export function AnnouncementsBanner() {
  const t = useT();
  const locale = useLocale();
  const live = useTempleLive();
  if (!live || live.status.status !== "ready") return null;
  const { announcements, pause, emergency } = live.status.data;
  if (announcements.length === 0 && !pause && !emergency) return null;
  return (
    <section aria-label={t("announce.region")} aria-live="polite" className="flex flex-col gap-3">
      {emergency && (
        <div role="alert" className="rounded-lg border-2 border-danger bg-danger/10 p-5">
          <h2 className="text-lg font-bold text-danger">⚠️ {t("temple.emergency.title")}</h2>
          <p className="mt-2 whitespace-pre-line text-base font-medium">{emergency.message}</p>
          <p className="mt-2 text-sm">
            {t("temple.emergency.since", { time: formatDateTime(emergency.startedAt, locale) })}
          </p>
        </div>
      )}
      {pause && !emergency && (
        <p className="rounded-md border border-danger/50 bg-danger/10 p-4 font-medium">
          {t("temple.pausedBanner", { reason: pause.reason })}
        </p>
      )}
      {announcements.map((a) => (
        <article key={a.id} className={`rounded-md border p-4 ${TONE[a.severity]}`}>
          <p className="text-xs font-semibold uppercase tracking-wide">
            {t(`announce.severity.${a.severity}` as MessageKey)}
          </p>
          <h2 className="mt-1 font-semibold">{a.title}</h2>
          <p className="mt-1 whitespace-pre-line text-sm">{a.body}</p>
          {a.endsAt && (
            <p className="mt-2 text-xs text-text-muted">
              {t("announce.until", { time: formatDateTime(a.endsAt, locale) })}
            </p>
          )}
        </article>
      ))}
    </section>
  );
}
