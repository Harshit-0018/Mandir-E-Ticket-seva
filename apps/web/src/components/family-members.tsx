"use client";

import type { AgeBand, SavedAttendee } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { Alert, Button } from "@mds/ui-web";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useT } from "@/lib/i18n-client";

const AGES: AgeBand[] = ["ADULT", "SENIOR", "CHILD"];
const field =
  "min-h-12 w-full rounded-xl border-2 border-border bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Loads the signed-in person's saved family members (empty when signed out or unavailable). */
export function useFamily(enabled = true) {
  const [items, setItems] = useState<SavedAttendee[]>([]);
  const [max, setMax] = useState(12);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    const { data } = await api.GET("/v1/me/attendees").catch(() => ({ data: undefined }));
    if (data) {
      setItems(data.items);
      setMax(data.max);
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);
  return { items, max, loaded, reload };
}

/** Account page: add, rename and remove saved family members (name and age group only). */
export function FamilyMembers() {
  const t = useT();
  const { items, max, loaded, reload } = useFamily();
  const [name, setName] = useState("");
  const [age, setAge] = useState<AgeBand>("ADULT");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editAge, setEditAge] = useState<AgeBand>("ADULT");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const full = items.length >= max;

  const fail = (status: number | undefined) =>
    setError(status === 409 ? (full ? t("family.full") : t("family.duplicate")) : t("web.apiUnavailable"));

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy("add");
    setError(null);
    const res = await api.POST("/v1/me/attendees", {
      body: { displayName: name.trim(), ageBand: age },
    });
    setBusy(null);
    if (!res.data) return fail(res.response.status);
    setName("");
    setAge("ADULT");
    await reload();
  }

  async function saveEdit(e: FormEvent, id: string) {
    e.preventDefault();
    setBusy(id);
    setError(null);
    const res = await api.PUT("/v1/me/attendees/{attendeeId}", {
      params: { path: { attendeeId: id } },
      body: { displayName: editName.trim(), ageBand: editAge },
    });
    setBusy(null);
    if (!res.data) return fail(res.response.status);
    setEditing(null);
    await reload();
  }

  async function remove(id: string) {
    setBusy(id);
    setError(null);
    const res = await api.DELETE("/v1/me/attendees/{attendeeId}", {
      params: { path: { attendeeId: id } },
    });
    setBusy(null);
    setConfirm(null);
    const status = res.response.status;
    if (status !== 204 && status !== 404) return fail(status);
    await reload();
  }

  return (
    <section id="family" aria-labelledby="family-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="family-heading" className="text-xl font-semibold">
          {t("family.title")}
        </h2>
        {loaded && (
          <span className="text-sm text-text-muted">{t("family.count", { n: items.length, max })}</span>
        )}
      </div>
      <p className="text-text-muted">{t("family.help")}</p>
      {error && <Alert tone="error">{error}</Alert>}
      {loaded && items.length === 0 && <p className="text-text-muted">{t("family.none")}</p>}
      <ul className="flex flex-col gap-2" aria-label={t("family.title")}>
        {items.map((p) => (
          <li key={p.id} className="rounded-md border border-border p-3" data-family-member={p.displayName}>
            {editing === p.id ? (
              <form
                onSubmit={(e) => void saveEdit(e, p.id)}
                className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]"
              >
                <label className="flex flex-col gap-1 text-sm font-medium">
                  {t("family.name")}
                  <input
                    required
                    maxLength={80}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className={field}
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm font-medium">
                  {t("family.ageBand")}
                  <select
                    value={editAge}
                    onChange={(e) => setEditAge(e.target.value as AgeBand)}
                    className={field}
                  >
                    {AGES.map((a) => (
                      <option key={a} value={a}>
                        {t(`book.age.${a}` as MessageKey)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end gap-2">
                  <Button type="submit" loading={busy === p.id}>
                    {t("family.save")}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                    {t("family.cancel")}
                  </Button>
                </div>
              </form>
            ) : confirm === p.id ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{t("family.removeConfirm", { name: p.displayName })}</span>
                <span className="flex gap-2">
                  <Button variant="danger" loading={busy === p.id} onClick={() => void remove(p.id)}>
                    {t("family.confirmRemove")}
                  </Button>
                  <Button variant="secondary" onClick={() => setConfirm(null)}>
                    {t("family.cancel")}
                  </Button>
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{p.displayName}</span>
                  <span className="text-text-muted"> · {t(`book.age.${p.ageBand}` as MessageKey)}</span>
                </span>
                <span className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={t("family.edit", { name: p.displayName })}
                    onClick={() => {
                      setEditing(p.id);
                      setEditName(p.displayName);
                      setEditAge(p.ageBand);
                    }}
                  >
                    ✎
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={t("family.remove", { name: p.displayName })}
                    onClick={() => setConfirm(p.id)}
                  >
                    ✕
                  </Button>
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
      {loaded && !full && (
        <form onSubmit={(e) => void add(e)} className="grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("family.name")}
            <input
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={field}
              autoComplete="off"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("family.ageBand")}
            <select value={age} onChange={(e) => setAge(e.target.value as AgeBand)} className={field}>
              {AGES.map((a) => (
                <option key={a} value={a}>
                  {t(`book.age.${a}` as MessageKey)}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <Button type="submit" variant="secondary" loading={busy === "add"}>
              {t("family.add")}
            </Button>
          </div>
        </form>
      )}
      {loaded && full && <p className="text-sm text-text-muted">{t("family.full")}</p>}
    </section>
  );
}
