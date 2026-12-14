"use client";

import { type JoinRequest, JoinRequestStatus } from "@mds/contracts";
import { formatDateTime } from "@mds/i18n";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SelectField,
  Spinner,
  TextAreaField,
} from "@mds/ui-web";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";

const LANG: Record<string, string> = { en: "English", hi: "हिन्दी", ta: "தமிழ்" };
const statusTone = { NEW: "info", CONTACTED: "warning", ONBOARDED: "success", CLOSED: "neutral" } as const;

function Requests() {
  const [filter, setFilter] = useState<JoinRequestStatus | "">("NEW");
  const [items, setItems] = useState<JoinRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setItems(null);
    const { data, error: err } = await api.GET("/v1/admin/temple-requests", {
      params: { query: filter ? { status: filter } : {} },
    });
    if (data) setItems(data.items);
    else setError(problemMessage(err));
  }, [filter]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PageHeader
        title={t("pilot.requests.title")}
        help={t("pilot.requests.subtitle")}
        helpLabel={t("console.howItWorks")}
      />
      {error && <Alert tone="error">{error}</Alert>}
      <div className="mb-4 max-w-xs">
        <SelectField
          label={t("pilot.requests.filter")}
          value={filter}
          onChange={(e) => setFilter(e.target.value as JoinRequestStatus | "")}
        >
          <option value="">{t("pilot.requests.all")}</option>
          {JoinRequestStatus.options.map((s) => (
            <option key={s} value={s}>
              {t(`pilot.requestStatus.${s}`)}
            </option>
          ))}
        </SelectField>
      </div>
      {!items ? (
        !error && <Spinner label={t("common.loading")} />
      ) : items.length === 0 ? (
        <EmptyState>{t("pilot.requests.empty")}</EmptyState>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {items.map((r) => (
            <li key={r.id}>
              <RequestCard r={r} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function RequestCard({ r }: { r: JoinRequest }) {
  // The card stays in place after saving (even if it no longer matches the filter) so staff see the result.
  const [saved, setSaved] = useState<JoinRequestStatus>(r.status);
  const [status, setStatus] = useState<JoinRequestStatus>(r.status);
  const [note, setNote] = useState(r.staffNote ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { data, error } = await api.PATCH("/v1/admin/temple-requests/{id}", {
        params: { path: { id: r.id } },
        body: { status, staffNote: note.trim() || null },
      });
      if (data) {
        setSaved(data.status);
        setMsg({ tone: "success", text: t("pilot.requests.saved") });
      } else setMsg({ tone: "error", text: problemMessage(error) });
    } catch {
      setMsg({ tone: "error", text: t("common.networkError") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{r.templeName}</h2>
        <Badge tone={statusTone[saved]}>{t(`pilot.requestStatus.${saved}`)}</Badge>
      </div>
      <p className="text-sm">
        {r.city}, {r.state}
      </p>
      <p className="text-sm">{t("pilot.requests.contact", { name: r.contactName, role: r.contactRole })}</p>
      <p className="text-sm">
        <a className="underline" href={`mailto:${r.email}`}>
          {r.email}
        </a>
        {r.phone && (
          <>
            {" · "}
            <a className="underline" href={`tel:${r.phone.replace(/[^+\d]/g, "")}`}>
              {r.phone}
            </a>
          </>
        )}
      </p>
      <p className="text-sm">
        {t("pilot.requests.interests")}: {r.interests.map((i) => t(`pilot.interest.${i}`)).join(", ")}
      </p>
      {r.message && (
        <p className="whitespace-pre-line rounded-md bg-surface-muted p-3 text-sm">{r.message}</p>
      )}
      <p className="text-xs text-text-muted">
        {t("pilot.requests.received", { date: formatDateTime(r.createdAt) })} ·{" "}
        {t("pilot.requests.language", { lang: LANG[r.locale] ?? r.locale })}
      </p>
      <form onSubmit={save} className="mt-auto flex flex-col gap-3 border-t border-border pt-3">
        <SelectField
          label={t("pilot.requests.status")}
          value={status}
          onChange={(e) => setStatus(e.target.value as JoinRequestStatus)}
        >
          {JoinRequestStatus.options.map((s) => (
            <option key={s} value={s}>
              {t(`pilot.requestStatus.${s}`)}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          label={t("pilot.requests.note")}
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <div>
          <Button type="submit" loading={busy}>
            {t("pilot.requests.save")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function TempleRequestsPage() {
  return (
    <AppShell>
      <Requests />
    </AppShell>
  );
}
