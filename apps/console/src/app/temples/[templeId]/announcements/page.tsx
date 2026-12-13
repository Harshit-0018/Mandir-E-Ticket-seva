"use client";

import {
  type Announcement,
  type AnnouncementList,
  type AnnouncementSeverity,
  templeRoleAllows,
} from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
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
  TextField,
} from "@mds/ui-web";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { formatDateTime, istInputToIso } from "@/components/crowd-values";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

const SEVERITIES: AnnouncementSeverity[] = ["INFO", "ADVISORY", "URGENT"];
const EMPTY = { title: "", body: "", severity: "INFO" as AnnouncementSeverity, startsAt: "", endsAt: "" };
/** ISO instant → value for a datetime-local input in IST. */
const isoToIstInput = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 16) : "";

function liveState(a: Announcement, now: number): string {
  if (a.status !== "PUBLISHED") return t(`ann.status.${a.status}` as MessageKey);
  if (new Date(a.startsAt).getTime() > now) return t("ann.scheduled", { time: formatDateTime(a.startsAt) });
  if (a.endsAt && new Date(a.endsAt).getTime() <= now)
    return t("ann.ended", { time: formatDateTime(a.endsAt) });
  return t("ann.showing");
}

function Announcements() {
  const { templeId } = useParams<{ templeId: string }>();
  const { state } = useSession();
  const membership =
    state.status === "ready" ? state.me.memberships.find((m) => m.templeId === templeId) : undefined;
  const canManage = membership ? templeRoleAllows(membership.role, "announcements.manage") : false;

  const [list, setList] = useState<AnnouncementList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await api.GET("/v1/temples/{templeId}/announcements", {
      params: { path: { templeId } },
    });
    if (data) setList(data);
    else setError(problemMessage(err));
  }, [templeId]);

  useEffect(() => {
    void load();
  }, [load]);

  function edit(a: Announcement | null) {
    setEditing(a);
    setFormError(null);
    setForm(
      a
        ? {
            title: a.title,
            body: a.body,
            severity: a.severity,
            startsAt: isoToIstInput(a.startsAt),
            endsAt: isoToIstInput(a.endsAt),
          }
        : EMPTY,
    );
  }

  async function save(e: FormEvent, publish: boolean) {
    e.preventDefault();
    setBusy(publish ? "publish" : "draft");
    setFormError(null);
    const body = {
      title: form.title.trim(),
      body: form.body.trim(),
      severity: form.severity,
      ...(form.startsAt ? { startsAt: istInputToIso(form.startsAt) } : {}),
      endsAt: form.endsAt ? istInputToIso(form.endsAt) : null,
      publish,
    };
    const res = editing
      ? await api.PUT("/v1/temples/{templeId}/announcements/{id}", {
          params: { path: { templeId, id: editing.id } },
          body,
        })
      : await api.POST("/v1/temples/{templeId}/announcements", { params: { path: { templeId } }, body });
    setBusy(null);
    if (res.error) return setFormError(problemMessage(res.error));
    setNotice(res.data ? `${res.data.title}: ${t(`ann.status.${res.data.status}` as MessageKey)}` : null);
    edit(null);
    await load();
  }

  async function withdraw(a: Announcement) {
    setBusy(a.id);
    const { error: err } = await api.DELETE("/v1/temples/{templeId}/announcements/{id}", {
      params: { path: { templeId, id: a.id } },
    });
    setBusy(null);
    setConfirm(null);
    if (err) return setError(problemMessage(err));
    setNotice(`${a.title}: ${t("ann.status.WITHDRAWN")}`);
    await load();
  }

  const now = Date.now();
  const published = editing?.status === "PUBLISHED";
  return (
    <>
      <PageHeader title={t("ann.title")} />
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {canManage && (
        <Card>
          <h2 className="text-lg font-semibold">{editing ? t("ann.edit") : t("ann.new")}</h2>
          <form onSubmit={(e) => void save(e, true)} className="mt-3 flex flex-col gap-3">
            <TextField
              label={t("ann.fTitle")}
              required
              minLength={3}
              maxLength={120}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <TextAreaField
              label={t("ann.fBody")}
              required
              minLength={3}
              maxLength={1000}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <SelectField
                label={t("ann.fSeverity")}
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value as AnnouncementSeverity })}
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {t(`announce.severity.${s}` as MessageKey)}
                  </option>
                ))}
              </SelectField>
              <TextField
                label={t("ann.fStarts")}
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
              />
              <TextField
                label={t("ann.fEnds")}
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              />
            </div>
            {formError && <Alert tone="error">{formError}</Alert>}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={busy === "publish"}>
                {published ? t("ann.saveChanges") : t("ann.publish")}
              </Button>
              {!published && (
                <Button
                  type="button"
                  variant="secondary"
                  loading={busy === "draft"}
                  onClick={(e) => void save(e, false)}
                >
                  {t("ann.saveDraft")}
                </Button>
              )}
              {editing && (
                <Button type="button" variant="ghost" onClick={() => edit(null)}>
                  {t("ann.cancel")}
                </Button>
              )}
            </div>
          </form>
        </Card>
      )}

      {!list ? (
        <Spinner label={t("common.loading")} />
      ) : list.items.length === 0 ? (
        <EmptyState title={t("ann.emptyTitle")}>{t("ann.emptyHelp")}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.items.map((a) => (
            <li key={a.id}>
              <Card>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      a.severity === "URGENT" ? "warning" : a.severity === "ADVISORY" ? "info" : "neutral"
                    }
                  >
                    {t(`announce.severity.${a.severity}` as MessageKey)}
                  </Badge>
                  <Badge tone={a.status === "PUBLISHED" ? "success" : "neutral"}>{liveState(a, now)}</Badge>
                </div>
                <h3 className="mt-2 font-semibold">{a.title}</h3>
                <p className="mt-1 whitespace-pre-line text-sm">{a.body}</p>
                {canManage && a.status !== "WITHDRAWN" && (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Button size="sm" variant="secondary" onClick={() => edit(a)}>
                      {t("ann.edit")}
                    </Button>
                    {confirm === a.id ? (
                      <>
                        <span className="text-sm">{t("ann.withdrawConfirm", { title: a.title })}</span>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={busy === a.id}
                          onClick={() => void withdraw(a)}
                        >
                          {t("ann.withdraw")}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                          {t("ann.cancel")}
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="danger" onClick={() => setConfirm(a.id)}>
                        {t("ann.withdraw")}
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function AnnouncementsPage() {
  return (
    <AppShell>
      <Announcements />
    </AppShell>
  );
}
