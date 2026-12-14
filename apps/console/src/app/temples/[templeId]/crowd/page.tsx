"use client";

import {
  type CrowdMetric,
  type CrowdSettings,
  type CurrentCrowd,
  type GateOptions,
  type ObservationList,
  templeRoleAllows,
} from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Button, Card, PageHeader, SelectField, Spinner, TextField, HowItWorks } from "@mds/ui-web";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ClassBadge, CurrentCrowdList, formatClock } from "@/components/crowd-values";
import { DevoteeOutlook } from "@/components/devotee-outlook";
import { AlertsCard, CounterKeysCard, ForecastCard, HeatTiles, ModelRunsCard } from "@/components/crowd-v2";
import { QuickCrowd } from "@/components/quick-crowd";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

const METRICS: CrowdMetric[] = ["QUEUE_LENGTH", "WAIT_MINUTES", "DENSITY_LEVEL"];
const LEVELS = ["LOW", "MODERATE", "HIGH", "VERY_HIGH"] as const;

function Crowd() {
  const { templeId } = useParams<{ templeId: string }>();
  const { state } = useSession();
  const membership =
    state.status === "ready" ? state.me.memberships.find((m) => m.templeId === templeId) : undefined;
  const canRecord = membership ? templeRoleAllows(membership.role, "crowd.record") : false;
  const canSettings = membership ? templeRoleAllows(membership.role, "temple.settings.manage") : false;
  const isDemo = membership?.bookingMode === "DEMO";

  const [current, setCurrent] = useState<CurrentCrowd | null>(null);
  const [history, setHistory] = useState<ObservationList | null>(null);
  const [gates, setGates] = useState<GateOptions["items"]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [metric, setMetric] = useState<CrowdMetric>("QUEUE_LENGTH");
  const [value, setValue] = useState("");
  const [gateId, setGateId] = useState("");
  const [note, setNote] = useState("");
  const [recordError, setRecordError] = useState<string | null>(null);

  const [settings, setSettings] = useState<CrowdSettings | null>(null);
  const [thresholds, setThresholds] = useState({ moderate: "", high: "", veryHigh: "" });
  const [alertWait, setAlertWait] = useState({ yellow: "45", orange: "90", red: "150" });
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const path = { params: { path: { templeId } } };

  const load = useCallback(async () => {
    const p = { params: { path: { templeId } } };
    const [c, h] = await Promise.all([
      api.GET("/v1/temples/{templeId}/crowd/current", p),
      api.GET("/v1/temples/{templeId}/crowd/observations", p),
    ]);
    if (c.data) setCurrent(c.data);
    if (h.data) setHistory(h.data);
    if (c.error || h.error) setError(problemMessage(c.error ?? h.error));
  }, [templeId]);

  useEffect(() => {
    void load();
    const p = { params: { path: { templeId } } };
    void api.GET("/v1/temples/{templeId}/crowd/settings", p).then(({ data }) => {
      if (!data) return;
      setSettings(data);
      setThresholds({
        moderate: String(data.levelThresholds?.moderate ?? ""),
        high: String(data.levelThresholds?.high ?? ""),
        veryHigh: String(data.levelThresholds?.veryHigh ?? ""),
      });
      if (data.alertWaitMinutes) {
        setAlertWait({
          yellow: String(data.alertWaitMinutes.yellow),
          orange: String(data.alertWaitMinutes.orange),
          red: String(data.alertWaitMinutes.red),
        });
      }
    });
  }, [load, templeId]);

  useEffect(() => {
    if (!canRecord) return;
    void api
      .GET("/v1/temples/{templeId}/gates", { params: { path: { templeId } } })
      .then(({ data }) => data && setGates(data.items));
  }, [templeId, canRecord]);

  async function record(e: FormEvent) {
    e.preventDefault();
    setBusy("record");
    setRecordError(null);
    setNotice(null);
    const { error: err } = await api.POST("/v1/temples/{templeId}/crowd/observations", {
      ...path,
      body: {
        metric,
        value: Number(value),
        gateId: gateId || null,
        ...(note.trim() ? { note: note.trim() } : {}),
      },
    });
    setBusy(null);
    if (err) return setRecordError(problemMessage(err));
    setValue("");
    setNote("");
    setNotice(t("crowdc.saved"));
    await load();
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setBusy("settings");
    setSettingsError(null);
    setNotice(null);
    const any = thresholds.moderate || thresholds.high || thresholds.veryHigh;
    const { data, error: err } = await api.PUT("/v1/temples/{templeId}/crowd/settings", {
      ...path,
      body: {
        nominalThroughputPerMinute: settings.nominalThroughputPerMinute,
        freshnessMinutes: settings.freshnessMinutes,
        levelThresholds: any
          ? {
              moderate: Number(thresholds.moderate),
              high: Number(thresholds.high),
              veryHigh: Number(thresholds.veryHigh),
            }
          : null,
        alertWaitMinutes: {
          yellow: Number(alertWait.yellow),
          orange: Number(alertWait.orange),
          red: Number(alertWait.red),
        },
      },
    });
    setBusy(null);
    if (err) return setSettingsError(problemMessage(err));
    if (data) setSettings(data);
    setNotice(t("crowdc.settingsSaved"));
    await load();
  }

  async function simulate() {
    setBusy("simulate");
    setNotice(null);
    const { data, error: err } = await api.POST("/v1/temples/{templeId}/crowd/simulate", {
      ...path,
      body: { days: 56 },
    });
    setBusy(null);
    if (err) return setError(problemMessage(err));
    setNotice(t("crowdc.simulated", { count: data?.observations ?? 0 }));
    await load();
  }

  const metricLabel = (m: CrowdMetric) => t(`crowdc.metric.${m}` as MessageKey);
  const valueText = (m: CrowdMetric, v: number) =>
    m === "DENSITY_LEVEL" ? t(`crowd.level.${LEVELS[Math.round(v) - 1] ?? "LOW"}` as MessageKey) : String(v);

  return (
    <>
      <PageHeader title={t("crowdc.title")} help={t("crowd.subtitle")} helpLabel={t("console.howItWorks")} />
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {canRecord && <QuickCrowd templeId={templeId} onSaved={() => void load()} />}

      {canRecord && (
        <Card>
          <h2 className="text-lg font-semibold">{t("crowdc.record")}</h2>
          <form onSubmit={record} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SelectField
              label={t("crowdc.metric")}
              value={metric}
              onChange={(e) => {
                setMetric(e.target.value as CrowdMetric);
                setValue("");
              }}
            >
              {METRICS.map((m) => (
                <option key={m} value={m}>
                  {metricLabel(m)}
                </option>
              ))}
            </SelectField>
            {metric === "DENSITY_LEVEL" ? (
              <SelectField
                label={t("crowdc.value")}
                value={value}
                required
                onChange={(e) => setValue(e.target.value)}
              >
                <option value="" disabled>
                  —
                </option>
                {LEVELS.map((l, i) => (
                  <option key={l} value={i + 1}>
                    {t(`crowd.level.${l}` as MessageKey)}
                  </option>
                ))}
              </SelectField>
            ) : (
              <TextField
                label={t("crowdc.value")}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                required
                value={value}
                error={recordError}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
            <SelectField label={t("crowdc.zone")} value={gateId} onChange={(e) => setGateId(e.target.value)}>
              <option value="">{t("crowd.wholeTemple")}</option>
              {gates.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </SelectField>
            <TextField
              label={t("crowdc.note")}
              value={note}
              maxLength={280}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button type="submit" loading={busy === "record"} className="self-start">
              {t("crowdc.save")}
            </Button>
            {metric === "DENSITY_LEVEL" && recordError && <Alert tone="error">{recordError}</Alert>}
          </form>
        </Card>
      )}

      <AlertsCard templeId={templeId} canAck={canRecord} />

      <Card>
        <h2 className="text-lg font-semibold">{t("crowdc.heat")}</h2>
        <div className="mt-3">
          {current ? <HeatTiles crowd={current} /> : <Spinner label={t("common.loading")} />}
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">{t("crowdc.current")}</h2>
        <div className="mt-3 flex flex-col gap-3">
          <DevoteeOutlook templeId={templeId} version={current?.generatedAt ?? ""} />
          {current ? <CurrentCrowdList crowd={current} /> : <Spinner label={t("common.loading")} />}
        </div>
      </Card>

      <ForecastCard templeId={templeId} />
      <ModelRunsCard templeId={templeId} />

      <Card>
        <h2 className="text-lg font-semibold">{t("crowdc.history")}</h2>
        {!history ? (
          <Spinner label={t("common.loading")} />
        ) : history.items.length === 0 ? (
          <p className="mt-2 text-text-muted">
            {t("crowdc.noHistory")} {canRecord && t("crowdc.noHistoryHelp")}
          </p>
        ) : (
          <div className="relative mt-3 overflow-x-auto rounded-lg border border-border" tabIndex={0}>
            <table className="w-full min-w-[40rem] text-left text-sm">
              <caption className="sr-only">{t("crowdc.history")}</caption>
              <thead className="bg-surface-muted">
                <tr>
                  {(["time", "where", "what", "value", "class", "by"] as const).map((c) => (
                    <th key={c} scope="col" className="px-3 py-2">
                      {t(`crowdc.col.${c}` as MessageKey)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.items.map((o) => (
                  <tr key={o.id} className="border-t border-border">
                    <td className="px-3 py-2 tabular-nums">{formatClock(o.observedAt)}</td>
                    <td className="px-3 py-2">{o.gateName ?? t("crowd.wholeTemple")}</td>
                    <td className="px-3 py-2">{metricLabel(o.metric)}</td>
                    <th scope="row" className="px-3 py-2 font-medium tabular-nums">
                      {valueText(o.metric, o.value)}
                      {o.note && <span className="block font-normal text-text-muted">{o.note}</span>}
                    </th>
                    <td className="px-3 py-2">
                      <ClassBadge dataClass={o.dataClass} />
                    </td>
                    <td className="px-3 py-2">{o.recordedBy ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {settings && canSettings && (
        <Card>
          <h2 className="text-lg font-semibold">{t("crowdc.settings")}</h2>
          <form onSubmit={saveSettings} className="mt-3 flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label={t("crowdc.throughput")}
                help={t("crowdc.throughputHelp")}
                type="number"
                min={0.1}
                step={0.1}
                required
                value={settings.nominalThroughputPerMinute}
                onChange={(e) =>
                  setSettings({ ...settings, nominalThroughputPerMinute: Number(e.target.value) })
                }
              />
              <TextField
                label={t("crowdc.freshness")}
                type="number"
                min={5}
                max={240}
                required
                value={settings.freshnessMinutes}
                onChange={(e) => setSettings({ ...settings, freshnessMinutes: Number(e.target.value) })}
              />
            </div>
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-medium">{t("crowdc.thresholds")}</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                {(["moderate", "high", "veryHigh"] as const).map((k) => (
                  <TextField
                    key={k}
                    label={t(`crowdc.${k}` as MessageKey)}
                    type="number"
                    min={1}
                    value={thresholds[k]}
                    onChange={(e) => setThresholds({ ...thresholds, [k]: e.target.value })}
                  />
                ))}
              </div>
            </fieldset>
            <fieldset className="min-w-0">
              <legend className="mb-1 text-sm font-medium">{t("crowdc.alertThresholds")}</legend>
              <HowItWorks label={t("console.howItWorks")}>{t("crowdc.alertThresholdsHelp")}</HowItWorks>
              <div className="grid gap-3 sm:grid-cols-3">
                {(["yellow", "orange", "red"] as const).map((k) => (
                  <TextField
                    key={k}
                    label={t(`crowdc.${k}` as MessageKey)}
                    type="number"
                    min={1}
                    max={600}
                    required
                    value={alertWait[k]}
                    onChange={(e) => setAlertWait({ ...alertWait, [k]: e.target.value })}
                  />
                ))}
              </div>
            </fieldset>
            {settingsError && <Alert tone="error">{settingsError}</Alert>}
            <Button type="submit" variant="secondary" className="self-start" loading={busy === "settings"}>
              {t("crowdc.saveSettings")}
            </Button>
          </form>
        </Card>
      )}

      {canSettings && <CounterKeysCard templeId={templeId} />}

      {isDemo && canSettings && (
        <Card>
          <h2 className="text-lg font-semibold">{t("crowdc.simulate")}</h2>
          <HowItWorks label={t("console.howItWorks")}>{t("crowdc.simulateHelp")}</HowItWorks>
          <Button
            variant="secondary"
            className="mt-3"
            loading={busy === "simulate"}
            onClick={() => void simulate()}
          >
            {t("crowdc.simulateRun")}
          </Button>
        </Card>
      )}
    </>
  );
}

export default function CrowdPage() {
  return (
    <AppShell>
      <Crowd />
    </AppShell>
  );
}
