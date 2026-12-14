"use client";

import { BookingMode, platformRolesAllow, type TempleTenant } from "@mds/contracts";
import Link from "next/link";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SelectField,
  Spinner,
  TextField,
} from "@mds/ui-web";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);

function Temples() {
  const [items, setItems] = useState<TempleTenant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const { state: session } = useSession();
  const canEditContent =
    session.status === "ready" && platformRolesAllow(session.me.platformRoles, "platform.content.edit");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [bookingMode, setBookingMode] = useState<BookingMode>("DEMO");
  const [adminEmail, setAdminEmail] = useState("");

  const load = useCallback(async () => {
    const { data, error: err } = await api.GET("/v1/admin/temples");
    if (data) setItems(data.items);
    else setError(problemMessage(err));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const email = adminEmail.trim().toLowerCase();
      const { data, error: err } = await api.POST("/v1/admin/temples", {
        body: { name: name.trim(), slug, bookingMode, ...(email ? { adminEmail: email } : {}) },
      });
      if (!data) return setError(problemMessage(err));
      setNotice(t("temples.created", { name: data.name }));
      setName("");
      setSlug("");
      setSlugTouched(false);
      setAdminEmail("");
      await load();
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={t("temples.title")}
        help={t("temples.subtitle")}
        helpLabel={t("console.howItWorks")}
      />
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <section aria-label={t("temples.title")}>
          {!items ? (
            !error && <Spinner label={t("common.loading")} />
          ) : items.length === 0 ? (
            <EmptyState>{t("temples.empty")}</EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((tp) => (
                <li key={tp.id}>
                  <Card className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">{tp.name}</h2>
                      <p className="font-mono text-xs text-text-muted">{tp.slug}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge tone={tp.bookingMode === "DEMO" ? "warning" : "info"}>
                        {t(`bookingMode.${tp.bookingMode}`)}
                      </Badge>
                      <Badge>{t(`status.${tp.status}`)}</Badge>
                      {tp.bookingMode !== "DEMO" && (
                        <Link
                          href={`/admin/temples/${tp.id}/permissions`}
                          aria-label={`${t("pilot.permissions")}: ${tp.name}`}
                          className="inline-flex min-h-10 items-center rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-muted"
                        >
                          {t("pilot.permissions")}
                        </Link>
                      )}
                      {canEditContent && (
                        <Link
                          href={`/admin/temples/${tp.id}/content`}
                          aria-label={`${t("nav.content")}: ${tp.name}`}
                          className="inline-flex min-h-10 items-center rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-muted"
                        >
                          {t("nav.content")}
                        </Link>
                      )}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Card className="flex flex-col gap-4 self-start">
          <h2 className="text-lg font-semibold">{t("temples.create")}</h2>
          <form onSubmit={create} className="flex flex-col gap-4">
            <TextField
              label={t("temples.name")}
              required
              minLength={2}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
            />
            <TextField
              label={t("temples.slug")}
              help={t("temples.slugHelp")}
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
            />
            <SelectField
              label={t("temples.bookingMode")}
              value={bookingMode}
              onChange={(e) => setBookingMode(e.target.value as BookingMode)}
            >
              {/* NATIVE needs a recorded permission first: create as information-only, then switch (ADR-046). */}
              {BookingMode.options
                .filter((m) => m !== "NATIVE")
                .map((m) => (
                  <option key={m} value={m}>
                    {t(`bookingMode.${m}`)}
                  </option>
                ))}
            </SelectField>
            <TextField
              label={t("temples.adminEmail")}
              help={t("temples.adminEmailHelp")}
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
            />
            <Button type="submit" loading={busy}>
              {t("temples.create")}
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}

export default function AdminTemplesPage() {
  return (
    <AppShell>
      <Temples />
    </AppShell>
  );
}
