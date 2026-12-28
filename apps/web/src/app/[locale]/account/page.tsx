"use client";
import { maskAccountEmail } from "@mds/contracts";

import { Alert, Button, Card, TextField } from "@mds/ui-web";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { FamilyMembers } from "@/components/family-members";
import { API_URL } from "@/lib/api";
import { api } from "@/lib/client";
import { useLocalePath, useT } from "@/lib/i18n-client";

type Me = { email: string; name: string };

/** Devotee account: profile, personal data download and account deletion (DPDP rights; ADR-033). */
export default function AccountPage() {
  const t = useT();
  const lp = useLocalePath();
  const router = useRouter();
  const [me, setMe] = useState<Me | null | "error">(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .GET("/v1/me")
      .then(({ data, response }) => {
        if (response.status === 401)
          router.replace(lp(`/sign-in?returnTo=${encodeURIComponent("/account")}`));
        else if (data) {
          setMe({ email: data.email, name: data.name });
          setName(data.name);
        } else setMe("error");
      })
      .catch(() => setMe("error"));
  }, [router, lp]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    const { data } = await api
      .PATCH("/v1/me", { body: { name: name.trim() } })
      .catch(() => ({ data: undefined }));
    setSaving(false);
    if (data) setSaved(true);
    else setError(t("common.genericError"));
  }

  async function download() {
    setDownloading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/v1/me/export`, { credentials: "include" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = new Blob([JSON.stringify(await res.json(), null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mandir-darshan-seva-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError(t("common.networkError"));
    } finally {
      setDownloading(false);
    }
  }

  async function remove(e: FormEvent) {
    e.preventDefault();
    if (confirmText !== "DELETE") return;
    setDeleting(true);
    setError(null);
    const { response, error: problem } = await api
      .DELETE("/v1/me", { body: { confirm: "DELETE" } })
      .catch(() => ({ response: undefined, error: undefined }));
    setDeleting(false);
    if (response?.status === 204) setDeleted(true);
    else if ((problem as { code?: string } | undefined)?.code === "ACCOUNT_HAS_STAFF_ACCESS")
      setError(t("account.deleteBlocked"));
    else setError(t("common.genericError"));
  }

  if (deleted) {
    return (
      <div className="container-page flex max-w-3xl flex-col gap-8 py-10 sm:py-14">
        <h1 className="display-title text-4xl leading-tight sm:text-5xl">{t("account.title")}</h1>
        <Alert tone="success">{t("account.deleted")}</Alert>
        <a href={lp("/")} className="font-medium text-primary underline-offset-4 hover:underline">
          {t("web.goHome")}
        </a>
      </div>
    );
  }

  return (
    <div className="container-page flex max-w-7xl flex-col gap-8 py-10 sm:py-14">
      <h1 className="display-title text-4xl leading-tight sm:text-5xl">{t("account.title")}</h1>
      {me === null && <p role="status">{t("common.loading")}</p>}
      {me === "error" && <Alert tone="error">{t("account.error")}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      {me && me !== "error" && (
        <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-8">
          <Card>
            <section aria-labelledby="profile-heading" className="flex flex-col gap-4">
              <h2 id="profile-heading" className="text-2xl">
                {t("account.profile")}
              </h2>
              <p>
                <span className="text-sm text-text-muted">{t("account.email")}: </span>
                <span className="break-all">{maskAccountEmail(me.email)}</span>
              </p>
              <form onSubmit={save} className="flex flex-col gap-4">
                <TextField
                  label={t("account.name")}
                  help={t("account.nameHelp")}
                  value={name}
                  maxLength={100}
                  autoComplete="name"
                  onChange={(e) => setName(e.target.value)}
                />
                <div className="flex items-center gap-3">
                  <Button type="submit" loading={saving} disabled={!name.trim()}>
                    {t("account.save")}
                  </Button>
                  <span role="status" className="text-sm text-text-muted">
                    {saved ? t("account.saved") : ""}
                  </span>
                </div>
              </form>
            </section>
          </Card>

          <Card>
            <FamilyMembers />
          </Card>

          <Card>
            <section aria-labelledby="data-heading" className="flex flex-col gap-3">
              <h2 id="data-heading" className="text-2xl">
                {t("account.dataTitle")}
              </h2>
              <p className="text-text-muted">{t("account.dataBody")}</p>
              <Button variant="secondary" className="w-fit" loading={downloading} onClick={download}>
                {downloading ? t("account.downloading") : t("account.download")}
              </Button>
            </section>
          </Card>

          <Card>
            <section aria-labelledby="delete-heading" className="flex flex-col gap-3">
              <h2 id="delete-heading" className="text-2xl">
                {t("account.deleteTitle")}
              </h2>
              <p className="text-text-muted">{t("account.deleteBody")}</p>
              <form onSubmit={remove} className="flex flex-col gap-3">
                <TextField
                  label={t("account.deleteConfirmLabel")}
                  value={confirmText}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => setConfirmText(e.target.value)}
                />
                <Button
                  type="submit"
                  variant="danger"
                  className="w-fit"
                  loading={deleting}
                  disabled={confirmText !== "DELETE"}
                >
                  {deleting ? t("account.deleting") : t("account.deleteButton")}
                </Button>
              </form>
            </section>
          </Card>
        </div>
      )}
    </div>
  );
}
