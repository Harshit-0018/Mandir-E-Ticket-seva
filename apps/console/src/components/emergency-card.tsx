"use client";

import type { TempleEmergency } from "@mds/contracts";
import { Alert, Button, Card, TextAreaField } from "@mds/ui-web";
import { useEffect, useState } from "react";
import { formatDateTime } from "@/components/crowd-values";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

/**
 * Emergency mode (ADR-049): one switch, always behind a confirmation. When on, it is the first thing on the
 * page, in danger colours and words ("Emergency mode is ON"), never colour alone.
 */
export function EmergencyCard({
  templeId,
  canManage,
  current,
  onChange,
}: {
  templeId: string;
  canManage: boolean;
  current: TempleEmergency | null;
  onChange: () => void;
}) {
  const [message, setMessage] = useState("");
  const [endMessage, setEndMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<TempleEmergency | null>(null);

  useEffect(() => {
    if (current) return;
    void api
      .GET("/v1/temples/{templeId}/emergency", { params: { path: { templeId } } })
      .then(({ data }) => setLast(data?.recent[0] ?? null));
  }, [templeId, current]);

  async function start() {
    setBusy(true);
    setError(null);
    const { error: err } = await api.POST("/v1/temples/{templeId}/emergency", {
      params: { path: { templeId } },
      body: { message: message.trim() },
    });
    setBusy(false);
    setConfirming(false);
    if (err) return setError(problemMessage(err));
    setMessage("");
    onChange();
  }

  async function end(id: string) {
    setBusy(true);
    setError(null);
    const { error: err } = await api.POST("/v1/temples/{templeId}/emergency/{emergencyId}/end", {
      params: { path: { templeId, emergencyId: id } },
      body: endMessage.trim() ? { message: endMessage.trim() } : {},
    });
    setBusy(false);
    setConfirming(false);
    if (err) return setError(problemMessage(err));
    setEndMessage("");
    onChange();
  }

  if (current) {
    return (
      <section
        aria-labelledby="emergency-heading"
        className="rounded-lg border-2 border-danger bg-danger/10 p-5"
      >
        <h2 id="emergency-heading" className="text-xl font-bold text-danger">
          ⚠️ {t("emerg.on")}
        </h2>
        <p className="mt-2 whitespace-pre-line font-medium">{current.message}</p>
        <p className="mt-2 text-sm text-text-muted">
          {t("emerg.since", { time: formatDateTime(current.startedAt), who: current.startedBy })}
        </p>
        <p className="mt-1 text-sm">
          {t("emerg.reached", {
            push: current.notified.push,
            email: current.notified.email,
            whatsapp: current.notified.whatsapp,
          })}
        </p>
        {error && (
          <div className="mt-3">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        {canManage && (
          <div className="mt-4 flex flex-col gap-3 border-t border-danger/30 pt-4">
            <TextAreaField
              label={t("emerg.endMessage")}
              value={endMessage}
              maxLength={500}
              rows={2}
              onChange={(e) => setEndMessage(e.target.value)}
            />
            {confirming ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium">{t("emerg.endConfirm")}</span>
                <Button loading={busy} onClick={() => void end(current.id)}>
                  {t("emerg.endYes")}
                </Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  {t("common.cancel")}
                </Button>
              </div>
            ) : (
              <Button className="self-start" onClick={() => setConfirming(true)}>
                {t("emerg.end")}
              </Button>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <Card>
      <h2 className="text-lg font-semibold">{t("emerg.title")}</h2>
      <p className="mt-2 text-sm text-text-muted">{t("emerg.off")}</p>
      {last?.endedAt && (
        <p className="mt-2 text-sm">
          {t("emerg.last", { start: formatDateTime(last.startedAt), end: formatDateTime(last.endedAt) })}
        </p>
      )}
      {error && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {canManage && (
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setConfirming(true);
          }}
        >
          <TextAreaField
            label={t("emerg.message")}
            help={t("emerg.messageHelp")}
            value={message}
            required
            minLength={5}
            maxLength={500}
            rows={3}
            onChange={(e) => setMessage(e.target.value)}
          />
          {confirming ? (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-danger/50 bg-danger/5 p-3">
              <span className="text-sm font-medium">{t("emerg.startConfirm")}</span>
              <Button variant="danger" loading={busy} onClick={() => void start()}>
                {t("emerg.startYes")}
              </Button>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                {t("common.cancel")}
              </Button>
            </div>
          ) : (
            <Button type="submit" variant="danger" className="self-start">
              {t("emerg.start")}
            </Button>
          )}
        </form>
      )}
    </Card>
  );
}
