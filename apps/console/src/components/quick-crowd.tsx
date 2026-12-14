"use client";

import type { MessageKey } from "@mds/i18n";
import { Alert, Button, Card, cx, HowItWorks } from "@mds/ui-web";
import { useState } from "react";
import { formatClock } from "@/components/crowd-values";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const LEVELS = [
  { key: "LOW", value: 1, cls: "border-success/50 bg-success/10 text-success" },
  { key: "MODERATE", value: 2, cls: "border-warning/50 bg-warning/10 text-warning" },
  { key: "HIGH", value: 3, cls: "border-danger/40 bg-danger/5 text-danger" },
  { key: "VERY_HIGH", value: 4, cls: "border-danger/70 bg-danger/15 text-danger" },
] as const;

/** Bars filled up to the level, so the level never rests on colour alone. */
function Bars({ n }: { n: number }) {
  return (
    <span aria-hidden="true" className="flex items-end gap-0.5">
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={cx("w-1.5 rounded-sm", i <= n ? "bg-current" : "bg-current/20")}
          style={{ height: `${6 + i * 4}px` }}
        />
      ))}
    </span>
  );
}

/**
 * One-tap crowd report for staff at the queue: four level buttons that save immediately, and a waiting
 * time set with plus and minus. Each tap is a normal staff observation (shown to devotees as reported by
 * the temple), so nothing here is estimated.
 */
export function QuickCrowd({
  templeId,
  onSaved,
  detailedHref,
}: {
  templeId: string;
  onSaved?: () => void;
  detailedHref?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [wait, setWait] = useState(15);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function report(metric: "DENSITY_LEVEL" | "WAIT_MINUTES", value: number, key: string) {
    setBusy(key);
    setError(null);
    setSaved(null);
    try {
      const { error: err } = await api.POST("/v1/temples/{templeId}/crowd/observations", {
        params: { path: { templeId } },
        body: { metric, value, gateId: null },
      });
      if (err) return setError(problemMessage(err));
      const time = formatClock(new Date().toISOString());
      setSaved(
        metric === "DENSITY_LEVEL"
          ? t("qc.savedLevel", { level: t(`crowd.level.${key}` as MessageKey), time })
          : t("qc.savedWait", { count: value, time }),
      );
      onSaved?.();
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("qc.title")}</h2>
        {detailedHref && (
          <a href={detailedHref} className="text-sm underline underline-offset-4">
            {t("qc.detailed")}
          </a>
        )}
      </div>
      <HowItWorks label={t("console.howItWorks")}>{t("qc.help")}</HowItWorks>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">{t("qc.level")}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {LEVELS.map((l) => (
            <button
              key={l.key}
              type="button"
              disabled={busy !== null}
              onClick={() => void report("DENSITY_LEVEL", l.value, l.key)}
              className={cx(
                "flex min-h-16 items-center justify-center gap-3 rounded-lg border-2 px-3 text-base font-semibold transition-transform active:scale-[0.97] disabled:opacity-60",
                l.cls,
              )}
            >
              <Bars n={l.value} />
              <span>{t(`crowd.level.${l.key}` as MessageKey)}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">{t("qc.wait")}</legend>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center overflow-hidden rounded-lg border border-border bg-surface">
            <button
              type="button"
              aria-label={t("qc.less")}
              onClick={() => setWait((w) => Math.max(0, w - 5))}
              className="flex size-12 items-center justify-center text-2xl hover:bg-surface-muted"
            >
              −
            </button>
            <output aria-live="polite" className="min-w-24 text-center text-xl font-semibold tabular-nums">
              {t("qc.minutes", { count: wait })}
            </output>
            <button
              type="button"
              aria-label={t("qc.more")}
              onClick={() => setWait((w) => Math.min(600, w + 5))}
              className="flex size-12 items-center justify-center text-2xl hover:bg-surface-muted"
            >
              +
            </button>
          </div>
          <Button
            variant="secondary"
            loading={busy === "wait"}
            disabled={busy !== null}
            onClick={() => void report("WAIT_MINUTES", wait, "wait")}
          >
            {t("qc.saveWait")}
          </Button>
        </div>
      </fieldset>

      {saved && <Alert tone="success">{saved}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
    </Card>
  );
}
