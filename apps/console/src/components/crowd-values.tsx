import type { CurrentCrowd, DataClass, ProvenancedValue } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Badge } from "@mds/ui-web";
import { t } from "@/lib/i18n";

const clock = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});
export const formatClock = (iso: string) => clock.format(new Date(iso));
const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

/** "2026-12-07T18:30" (an IST wall-clock time from a datetime-local input) → ISO instant. */
export const istInputToIso = (v: string) => new Date(`${v}:00+05:30`).toISOString();

const TONE: Record<DataClass, "neutral" | "info" | "success" | "warning"> = {
  OBSERVED: "success",
  ESTIMATED: "info",
  HISTORICAL: "neutral",
  FORECAST: "neutral",
  SIMULATED: "warning",
};

export function ClassBadge({ dataClass }: { dataClass: DataClass }) {
  return <Badge tone={TONE[dataClass]}>{t(`crowd.class.${dataClass}` as MessageKey)}</Badge>;
}

function Value({ v, label, children }: { v: ProvenancedValue<unknown>; label: string; children: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p>
        <span className="text-sm text-text-muted">{label}: </span>
        <span className="font-semibold">{children}</span>
      </p>
      <p className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
        <ClassBadge dataClass={v.dataClass} />
        <span>{formatClock(v.asOf)}</span>
        {v.dataClass === "ESTIMATED" && v.confidence !== undefined && (
          <span>{t("crowd.confidence", { percent: Math.round(v.confidence * 100) })}</span>
        )}
        {v.stale && <Badge tone="warning">{t("crowd.stale")}</Badge>}
      </p>
    </div>
  );
}

/** What devotees see now, zone by zone, always with each value's data class and time. */
export function CurrentCrowdList({ crowd }: { crowd: CurrentCrowd }) {
  if (crowd.zones.length === 0) return <p className="text-text-muted">{t("crowd.none")}</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {crowd.zones.map((z) => (
        <li key={z.gateId ?? "temple"} className="flex flex-col gap-2 rounded-md border border-border p-4">
          <h3 className="font-semibold">{z.name ?? t("crowd.wholeTemple")}</h3>
          {z.level && (
            <Value v={z.level} label={t("crowd.level")}>
              {t(`crowd.level.${z.level.value}` as MessageKey)}
            </Value>
          )}
          {z.wait && (
            <Value v={z.wait} label={t("crowd.wait")}>
              {z.wait.value.min === z.wait.value.max
                ? t("crowd.waitExact", { min: z.wait.value.min })
                : t("crowd.waitRange", { min: z.wait.value.min, max: z.wait.value.max })}
            </Value>
          )}
        </li>
      ))}
    </ul>
  );
}
