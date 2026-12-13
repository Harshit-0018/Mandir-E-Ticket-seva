"use client";

import type { PublicCrowdAlert } from "@mds/contracts";
import type { Translator } from "@mds/i18n";
import { formatClock, formatDate, formatDateTime, formatTime } from "@/lib/format";
import { useLocale, useT } from "@/lib/i18n-client";
import { classLabel } from "./provenance-badge";
import { useTempleLive } from "./temple-live";
import { VIG_EDGE, VIG_TINT, VigilanceChip } from "./vigilance";

const hour = (h: number) => formatTime(`${h}:00`);

function title(t: Translator, a: PublicCrowdAlert, locale: "en" | "hi" | "ta" | "te"): string {
  const zone = a.gate?.name ?? t("crowd.alert.wholeTemple");
  switch (a.kind) {
    case "CROWD_RISING":
      return t("crowd.alert.rising", { zone });
    case "CROWD_EASING":
      return t("crowd.alert.easing", { zone });
    case "FESTIVAL_PEAK":
      return t("crowd.alert.festival", {
        festival: a.params.festival?.names[locale] ?? "",
        date: formatDate(a.params.date ?? a.startsAt, locale),
      });
    case "FORECAST_PEAK":
      return t("crowd.alert.forecast", {
        date: formatDate(a.params.date ?? a.startsAt, locale),
        from: hour(a.params.fromHour ?? 0),
        to: hour(((a.params.toHour ?? 0) + 1) % 24),
      });
  }
}

function body(t: Translator, a: PublicCrowdAlert): string {
  switch (a.kind) {
    case "CROWD_RISING":
      return a.params.waitMin !== undefined && a.params.waitMax !== undefined
        ? t("crowd.alert.risingWait", { min: a.params.waitMin, max: a.params.waitMax })
        : t("crowd.alert.risingNoWait");
    case "CROWD_EASING":
      return t("crowd.alert.easingBody");
    case "FESTIVAL_PEAK":
      return a.params.festival?.templeFestival ? t("crowd.alert.festivalOwn") : t("crowd.alert.festivalBusy");
    case "FORECAST_PEAK":
      return t("crowd.alert.forecastBody", { minutes: a.params.waitMax ?? 0 });
  }
}

/**
 * Crowd warnings in effect at this temple, live (R3): rising and easing crowds, festival peaks and forecast
 * peaks, most serious first. Each states its colour in words and where its evidence comes from.
 */
export function CrowdAlerts() {
  const t = useT();
  const locale = useLocale();
  const live = useTempleLive();
  if (!live || live.status.status !== "ready") return null;
  const alerts = live.status.data.alerts ?? [];
  if (alerts.length === 0) return null;
  return (
    <section aria-labelledby="crowd-alerts-heading" aria-live="polite" className="flex flex-col gap-2">
      <h2 id="crowd-alerts-heading" className="sr-only">
        {t("crowd.alerts")}
      </h2>
      <ul className="grid gap-2 md:grid-cols-2">
        {alerts.map((a) => (
          <li
            key={a.id}
            data-alert-kind={a.kind}
            data-vigilance={a.vigilance}
            className={`flex min-w-0 flex-col gap-1.5 rounded-md border border-l-4 border-border p-4 ${VIG_EDGE[a.vigilance]} ${VIG_TINT[a.vigilance]}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <VigilanceChip v={a.vigilance} />
              <span
                className={`rounded-sm border px-1.5 py-0.5 text-xs font-medium ${
                  a.dataClass === "SIMULATED" ? "border-warning/60 bg-warning/15" : "border-border bg-surface"
                }`}
                data-data-class={a.dataClass}
              >
                {classLabel(t, a.dataClass)}
              </span>
            </div>
            <h3 className="font-semibold">{title(t, a, locale)}</h3>
            <p className="text-sm">{body(t, a)}</p>
            <p className="text-xs text-text-muted">
              {a.kind === "CROWD_RISING"
                ? t("crowd.alert.since", { time: formatClock(a.startsAt, locale) })
                : a.endsAt
                  ? t("crowd.alert.until", { time: formatDateTime(a.endsAt, locale) })
                  : null}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
