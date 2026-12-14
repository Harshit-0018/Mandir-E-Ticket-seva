"use client";

import type {
  CounterKey,
  CrowdAlert,
  CrowdForecast,
  CurrentCrowd,
  ForecastCell,
  GateOptions,
  ModelRunList,
  Vigilance,
} from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Badge, Button, Card, SelectField, Spinner, TextField, HowItWorks } from "@mds/ui-web";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { api, API_URL } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { ClassBadge, formatClock, formatDateTime } from "./crowd-values";

/**
 * R3 (ADR-042) staff views: crowd alerts on the Green / Yellow / Orange / Red scale, crowd by gate, the
 * forecast, forecast accuracy (model monitoring) and counter-device keys. Colour is always paired with words.
 */

const FILL: Record<Vigilance, string> = {
  GREEN: "bg-vig-green text-on-vig-green",
  YELLOW: "bg-vig-yellow text-on-vig-yellow",
  ORANGE: "bg-vig-orange text-on-vig-orange",
  RED: "bg-vig-red text-on-vig-red",
};
const EDGE: Record<Vigilance, string> = {
  GREEN: "border-l-vig-green",
  YELLOW: "border-l-vig-yellow",
  ORANGE: "border-l-vig-orange",
  RED: "border-l-vig-red",
};
const SHAPE: Record<Vigilance, string> = { GREEN: "●", YELLOW: "▲", ORANGE: "◆", RED: "■" };
const dayFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const fmtDay = (date: string) => dayFmt.format(new Date(`${date}T00:00:00Z`));
const hour12 = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 ? "pm" : "am"}`;

export function vigilanceText(v: Vigilance): string {
  return t("crowd.vigLabel", {
    colour: t(`crowd.vig.${v}` as MessageKey),
    meaning: t(`crowd.vigMeaning.${v}` as MessageKey),
  });
}

export function VigilanceChip({ v, short = false }: { v: Vigilance; short?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${FILL[v]}`}
      data-vigilance={v}
      title={short ? vigilanceText(v) : undefined}
    >
      <span aria-hidden="true">{SHAPE[v]}</span>
      {short ? (
        <>
          <span aria-hidden="true">{t(`crowd.vig.${v}` as MessageKey)}</span>
          <span className="sr-only">{vigilanceText(v)}</span>
        </>
      ) : (
        vigilanceText(v)
      )}
    </span>
  );
}

export function alertTitle(a: CrowdAlert): string {
  const zone = a.gate?.name ?? t("crowd.alert.wholeTemple");
  switch (a.kind) {
    case "CROWD_RISING":
      return t("crowd.alert.rising", { zone });
    case "CROWD_EASING":
      return t("crowd.alert.easing", { zone });
    case "FESTIVAL_PEAK":
      return t("crowd.alert.festival", {
        festival: a.params.festival?.names.en ?? "",
        date: fmtDay(a.params.date ?? a.startsAt.slice(0, 10)),
      });
    case "FORECAST_PEAK":
      return t("crowd.alert.forecast", {
        date: fmtDay(a.params.date ?? a.startsAt.slice(0, 10)),
        from: hour12(a.params.fromHour ?? 0),
        to: hour12(((a.params.toHour ?? 0) + 1) % 24),
      });
  }
}

function alertDetail(a: CrowdAlert): string {
  if (a.kind === "CROWD_RISING" && a.params.waitMin !== undefined && a.params.waitMax !== undefined) {
    return t("crowd.alert.risingWait", { min: a.params.waitMin, max: a.params.waitMax });
  }
  if (a.kind === "FESTIVAL_PEAK") {
    return a.params.festival?.templeFestival ? t("crowd.alert.festivalOwn") : t("crowd.alert.festivalBusy");
  }
  if (a.kind === "FORECAST_PEAK") return t("crowd.alert.forecastBody", { minutes: a.params.waitMax ?? 0 });
  if (a.kind === "CROWD_EASING") return t("crowd.alert.easingBody");
  return t("crowd.alert.risingNoWait");
}

/** Alerts in effect (or of the last 7 days), with "Mark as seen" for staff who can record crowds. */
export function AlertsCard({
  templeId,
  canAck,
  initial,
  onChange,
}: {
  templeId: string;
  canAck: boolean;
  /** Active alerts already loaded (the Today dashboard). */
  initial?: CrowdAlert[];
  onChange?: () => void;
}) {
  const [state, setState] = useState<"active" | "recent">("active");
  const [items, setItems] = useState<CrowdAlert[] | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    async (s: "active" | "recent") => {
      const { data, error: err } = await api.GET("/v1/temples/{templeId}/crowd/alerts", {
        params: { path: { templeId }, query: { state: s } },
      });
      if (data) setItems(data.items);
      else setError(problemMessage(err));
    },
    [templeId],
  );
  useEffect(() => {
    if (initial && state === "active") setItems(initial);
    else void load(state);
  }, [initial, load, state]);

  async function ack(id: string) {
    setBusy(id);
    const { error: err } = await api.POST("/v1/temples/{templeId}/crowd/alerts/{alertId}/acknowledge", {
      params: { path: { templeId, alertId: id } },
    });
    setBusy(null);
    if (err) return setError(problemMessage(err));
    await load(state);
    onChange?.();
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("crowdc.alerts")}</h2>
        <div role="group" aria-label={t("crowdc.alerts")} className="flex gap-1">
          {(["active", "recent"] as const).map((s) => (
            <Button
              key={s}
              size="sm"
              variant={state === s ? "primary" : "secondary"}
              aria-pressed={state === s}
              onClick={() => setState(s)}
            >
              {s === "active" ? t("crowd.alerts") : t("crowdc.alertsRecent")}
            </Button>
          ))}
        </div>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {!items ? (
        <Spinner label={t("common.loading")} />
      ) : items.length === 0 ? (
        <p className="mt-2 text-text-muted">{t("crowdc.alertsNone")}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {items.map((a) => (
            <li
              key={a.id}
              data-alert-kind={a.kind}
              className={`flex flex-wrap items-start justify-between gap-3 rounded-md border border-l-[6px] border-border p-3 ${EDGE[a.vigilance]} ${a.resolvedAt ? "opacity-70" : ""}`}
            >
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <VigilanceChip v={a.vigilance} />
                  <ClassBadge dataClass={a.dataClass} />
                </div>
                <p className="font-semibold">{alertTitle(a)}</p>
                <p className="text-sm">{alertDetail(a)}</p>
                <p className="text-xs text-text-muted">
                  {t("crowdc.raised", { time: formatDateTime(a.createdAt) })}
                  {a.resolvedAt && ` · ${t("crowdc.resolved", { time: formatDateTime(a.resolvedAt) })}`}
                  {a.acknowledgedAt &&
                    ` · ${t("crowdc.acked", { who: a.acknowledgedBy ?? "", time: formatDateTime(a.acknowledgedAt) })}`}
                </p>
              </div>
              {canAck && !a.acknowledgedAt && !a.resolvedAt && (
                <Button size="sm" variant="secondary" loading={busy === a.id} onClick={() => void ack(a.id)}>
                  {t("crowdc.ack")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Crowd by gate: one tile per zone, its warning colour, level and wait. */
export function HeatTiles({ crowd }: { crowd: CurrentCrowd }) {
  if (crowd.zones.length === 0) return <p className="text-text-muted">{t("crowdc.heatNone")}</p>;
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("crowdc.heat")}>
      {crowd.zones.map((z) => {
        const v = z.vigilance;
        return (
          <li
            key={z.gateId ?? "temple"}
            data-zone={z.gateId ?? "temple"}
            className={`flex flex-col gap-1.5 rounded-md border border-border p-3 ${v ? `border-l-[6px] ${EDGE[v]}` : "opacity-80"}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{z.name ?? t("crowd.wholeTemple")}</span>
              {v ? <VigilanceChip v={v} short /> : <Badge tone="warning">{t("crowd.stale")}</Badge>}
            </div>
            <p className="text-sm">
              {z.level && `${t("crowd.level")}: ${t(`crowd.level.${z.level.value}` as MessageKey)}`}
              {z.level && z.wait && " · "}
              {z.wait &&
                `${t("crowd.wait")}: ${
                  z.wait.value.min === z.wait.value.max
                    ? t("crowd.waitExact", { min: z.wait.value.min })
                    : t("crowd.waitRange", { min: z.wait.value.min, max: z.wait.value.max })
                }`}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** 14 days × open hours of expected waits, each cell coloured and written out; festival days marked. */
export function ForecastCard({ templeId }: { templeId: string }) {
  const [data, setData] = useState<CrowdForecast | null | undefined>(undefined);
  useEffect(() => {
    void api
      .GET("/v1/temples/{templeId}/crowd/forecast", { params: { path: { templeId } } })
      .then(({ data: d }) => setData(d ?? null));
  }, [templeId]);
  const f = data?.forecast;
  const cells = f?.value.cells ?? [];
  const days = [...new Set(cells.map((c) => c.date))];
  const hours = [...new Set(cells.map((c) => c.hour))].sort((a, b) => a - b);
  const at = new Map<string, ForecastCell>(cells.map((c) => [`${c.date}:${c.hour}`, c]));
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("crowdc.forecast")}</h2>
        {f && (
          <span className="flex items-center gap-2 text-xs text-text-muted">
            <ClassBadge dataClass={f.dataClass} />
            {formatDateTime(f.asOf)}
            {f.stale && <Badge tone="warning">{t("crowd.stale")}</Badge>}
          </span>
        )}
      </div>
      {data === undefined ? (
        <Spinner label={t("common.loading")} />
      ) : !f ? (
        <p className="mt-2 text-text-muted">{t("crowdc.forecastNone")}</p>
      ) : (
        <div className="relative mt-3 overflow-x-auto rounded-lg border border-border" tabIndex={0}>
          <table className="w-full border-separate border-spacing-0.5 text-xs">
            <caption className="sr-only">{t("crowdc.forecast")}</caption>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 bg-surface px-2 text-left">
                  {t("pattern.day")}
                </th>
                {hours.map((h) => (
                  <th key={h} scope="col" className="px-1 font-normal text-text-muted">
                    {hour12(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => {
                const fest = cells.find((c) => c.date === d && c.festival)?.festival;
                return (
                  <tr key={d}>
                    <th
                      scope="row"
                      className="sticky left-0 whitespace-nowrap bg-surface px-2 text-left font-medium"
                    >
                      {fmtDay(d)}
                      {fest && (
                        <span className="block text-[0.7rem] font-normal text-primary">
                          ✦ {fest.names.en}
                        </span>
                      )}
                    </th>
                    {hours.map((h) => {
                      const c = at.get(`${d}:${h}`);
                      return c ? (
                        <td
                          key={h}
                          className={`min-w-9 rounded px-1 py-1 text-center tabular-nums ${FILL[c.vigilance]}`}
                          title={`${Math.round(c.lo)}–${Math.round(c.hi)} min · ${vigilanceText(c.vigilance)}`}
                        >
                          {Math.round(c.p50)}
                        </td>
                      ) : (
                        <td key={h} className="text-center text-text-muted">
                          ·
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {(["GREEN", "YELLOW", "ORANGE", "RED"] as const).map((v) => (
          <li key={v}>
            <VigilanceChip v={v} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Forecaster runs: what each learned from and how far off it was on the held-out week. */
export function ModelRunsCard({ templeId }: { templeId: string }) {
  const [runs, setRuns] = useState<ModelRunList | null>(null);
  useEffect(() => {
    void api
      .GET("/v1/temples/{templeId}/crowd/model-runs", { params: { path: { templeId } } })
      .then(({ data }) => setRuns(data ?? { items: [] }));
  }, [templeId]);
  return (
    <Card>
      <h2 className="text-lg font-semibold">{t("crowdc.model")}</h2>
      <HowItWorks label={t("console.howItWorks")}>{t("crowdc.modelHelp")}</HowItWorks>
      {!runs ? (
        <Spinner label={t("common.loading")} />
      ) : runs.items.length === 0 ? (
        <p className="mt-2 text-text-muted">{t("crowdc.modelNone")}</p>
      ) : (
        <div className="relative mt-3 overflow-x-auto rounded-lg border border-border" tabIndex={0}>
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">{t("crowdc.model")}</caption>
            <thead className="bg-surface-muted">
              <tr>
                {(["ran", "status", "data", "mae", "coverage", "bias"] as const).map((c) => (
                  <th key={c} scope="col" className="px-3 py-2">
                    {t(`crowdc.model.${c}` as MessageKey)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {runs.items.slice(0, 12).map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 font-normal tabular-nums">
                    {formatDateTime(r.ranAt)}
                  </th>
                  <td className="px-3 py-2">
                    <Badge
                      tone={r.status === "OK" ? "success" : r.status === "FAILED" ? "warning" : "neutral"}
                    >
                      {t(`crowdc.model.status.${r.status}` as MessageKey)}
                    </Badge>
                    {r.dataClass && (
                      <span className="ml-2">
                        <ClassBadge dataClass={r.dataClass} />
                      </span>
                    )}
                    {r.note && <span className="block text-xs text-text-muted">{r.note}</span>}
                  </td>
                  <td className="px-3 py-2">
                    {t("crowdc.model.trained", { weeks: r.trainingWeeks, points: r.trainingPoints })}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {r.maeMinutes === null ? "—" : `${r.maeMinutes} min`}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {r.intervalCoverage === null ? "—" : `${Math.round(r.intervalCoverage * 100)}%`}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {r.bias === null ? "—" : `${r.bias > 0 ? "+" : ""}${r.bias} min`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** Keys for counter devices: create (shown once), list, revoke. */
export function CounterKeysCard({ templeId }: { templeId: string }) {
  const [keys, setKeys] = useState<CounterKey[] | null>(null);
  const [gates, setGates] = useState<GateOptions["items"]>([]);
  const [name, setName] = useState("");
  const [gateId, setGateId] = useState("");
  const [fresh, setFresh] = useState<{ name: string; key: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await api.GET("/v1/temples/{templeId}/crowd/counter-keys", {
      params: { path: { templeId } },
    });
    if (data) setKeys(data.items);
    else setError(problemMessage(err));
  }, [templeId]);
  useEffect(() => {
    void load();
    void api
      .GET("/v1/temples/{templeId}/gates", { params: { path: { templeId } } })
      .then(({ data }) => data && setGates(data.items));
  }, [load, templeId]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy("create");
    setError(null);
    setCopied(false);
    const { data, error: err } = await api.POST("/v1/temples/{templeId}/crowd/counter-keys", {
      params: { path: { templeId } },
      body: { name: name.trim(), ...(gateId ? { gateId } : {}) },
    });
    setBusy(null);
    if (!data) return setError(problemMessage(err));
    setFresh({ name: data.name, key: data.key });
    setName("");
    setGateId("");
    await load();
  }

  async function revoke(id: string) {
    setBusy(id);
    const { error: err } = await api.POST("/v1/temples/{templeId}/crowd/counter-keys/{keyId}/revoke", {
      params: { path: { templeId, keyId: id } },
    });
    setBusy(null);
    setConfirm(null);
    if (err) return setError(problemMessage(err));
    await load();
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">{t("crowdc.devices")}</h2>
      <HowItWorks label={t("console.howItWorks")}>{t("crowdc.devicesHelp")}</HowItWorks>
      {error && <Alert tone="error">{error}</Alert>}
      {fresh && (
        <div className="mt-3 rounded-md border border-warning/60 bg-warning/10 p-3" role="status">
          <p className="text-sm font-medium">{t("crowdc.deviceKeyOnce")}</p>
          <p className="mt-1 text-sm">{fresh.name}</p>
          <code
            className="mt-2 block break-all rounded bg-surface px-2 py-1 text-sm"
            data-testid="counter-key"
          >
            {fresh.key}
          </code>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={() => {
              void navigator.clipboard?.writeText(fresh.key).then(() => setCopied(true));
            }}
          >
            {copied ? t("crowdc.deviceCopied") : t("crowdc.deviceCopy")}
          </Button>
        </div>
      )}
      <form onSubmit={create} className="mt-3 grid gap-3 sm:grid-cols-3">
        <TextField
          label={t("crowdc.deviceName")}
          required
          minLength={2}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <SelectField
          label={t("crowdc.deviceGate")}
          value={gateId}
          onChange={(e) => setGateId(e.target.value)}
        >
          <option value="">{t("crowdc.deviceAnyGate")}</option>
          {gates.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </SelectField>
        <Button type="submit" variant="secondary" className="self-end" loading={busy === "create"}>
          {t("crowdc.deviceCreate")}
        </Button>
      </form>
      {!keys ? (
        <Spinner label={t("common.loading")} />
      ) : keys.length === 0 ? (
        <p className="mt-3 text-text-muted">{t("crowdc.devicesNone")}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {keys.map((k) => (
            <li
              key={k.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 ${k.revokedAt ? "opacity-60" : ""}`}
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {k.name} <span className="font-mono text-xs text-text-muted">{k.keyPrefix}…</span>
                </p>
                <p className="text-xs text-text-muted">
                  {k.gate?.name ?? t("crowdc.deviceAnyGate")} ·{" "}
                  {k.revokedAt
                    ? t("crowdc.deviceRevoked", { time: formatDateTime(k.revokedAt) })
                    : k.lastUsedAt
                      ? t("crowdc.deviceLastUsed", { time: formatClock(k.lastUsedAt) })
                      : t("crowdc.deviceNeverUsed")}
                </p>
              </div>
              {!k.revokedAt &&
                (confirm === k.id ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm">{t("crowdc.deviceRevokeConfirm", { name: k.name })}</span>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={busy === k.id}
                      onClick={() => void revoke(k.id)}
                    >
                      {t("crowdc.deviceRevoke")}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setConfirm(null)}>
                      {t("common.cancel")}
                    </Button>
                  </span>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setConfirm(k.id)}>
                    {t("crowdc.deviceRevoke")}
                  </Button>
                ))}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-text-muted">
        {t("crowdc.deviceHowTo", { url: `${API_URL}/v1/ingest/crowd` })}
      </p>
    </Card>
  );
}
