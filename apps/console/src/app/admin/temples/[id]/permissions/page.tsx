"use client";

import {
  AuthorisationScope,
  platformRolesAllow,
  type TempleAuthorisation,
  type TempleAuthorisationList,
  type TempleTenant,
} from "@mds/contracts";
import { formatDate, formatDateTime } from "@mds/i18n";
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
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const stateTone = { ACTIVE: "success", EXPIRED: "warning", REVOKED: "neutral" } as const;

function Permissions() {
  const { id } = useParams<{ id: string }>();
  const { state: session } = useSession();
  const canAuthorise =
    session.status === "ready" && platformRolesAllow(session.me.platformRoles, "platform.temples.authorise");
  const [temple, setTemple] = useState<TempleTenant | null>(null);
  const [data, setData] = useState<TempleAuthorisationList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [temples, auths] = await Promise.all([
      api.GET("/v1/admin/temples"),
      api.GET("/v1/admin/temples/{id}/authorisations", { params: { path: { id } } }),
    ]);
    setTemple(temples.data?.items.find((x) => x.id === id) ?? null);
    if (auths.data) setData(auths.data);
    else setError(problemMessage(auths.error));
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  async function switchBooking(bookingMode: "NATIVE" | "INFO_ONLY") {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { data: d, error: err } = await api.PUT("/v1/admin/temples/{id}/booking-mode", {
        params: { path: { id } },
        body: { bookingMode },
      });
      if (!d) return setError(problemMessage(err));
      setNotice(t(bookingMode === "NATIVE" ? "pilot.booking.switchedOn" : "pilot.booking.switchedOff"));
      await load();
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(false);
    }
  }

  if (!data) return error ? <Alert tone="error">{error}</Alert> : <Spinner label={t("common.loading")} />;
  const mode = data.bookingMode;

  return (
    <>
      <PageHeader
        title={t("pilot.permissionsTitle", { name: temple?.name ?? "" })}
        help={t("pilot.permissionsSubtitle")}
        helpLabel={t("console.howItWorks")}
      />
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-3" aria-labelledby="booking-title">
            <h2 id="booking-title" className="text-lg font-semibold">
              {t("pilot.booking.title")}
            </h2>
            <p>
              {mode === "NATIVE"
                ? t("pilot.booking.on")
                : mode === "INFO_ONLY"
                  ? t("pilot.booking.off")
                  : mode === "DEMO"
                    ? t("pilot.booking.demo")
                    : t("pilot.booking.external")}
            </p>
            {canAuthorise && mode === "INFO_ONLY" && (
              <div className="flex flex-col gap-2">
                <div>
                  <Button
                    disabled={!data.bookingAuthorised}
                    loading={busy}
                    onClick={() => void switchBooking("NATIVE")}
                  >
                    {t("pilot.booking.switchOn")}
                  </Button>
                </div>
                {!data.bookingAuthorised && (
                  <p className="text-sm text-text-muted">{t("pilot.booking.needsPermission")}</p>
                )}
              </div>
            )}
            {canAuthorise && mode === "NATIVE" && (
              <div className="flex flex-col gap-2">
                <div>
                  <Button variant="danger" loading={busy} onClick={() => void switchBooking("INFO_ONLY")}>
                    {t("pilot.booking.switchOff")}
                  </Button>
                </div>
                <p className="text-sm text-text-muted">{t("pilot.booking.offNote")}</p>
              </div>
            )}
          </Card>

          <section aria-labelledby="list-title" className="flex flex-col gap-3">
            <h2 id="list-title" className="text-lg font-semibold">
              {t("pilot.list.title")}
            </h2>
            {data.items.length === 0 ? (
              <EmptyState>{t("pilot.list.empty")}</EmptyState>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.items.map((a) => (
                  <li key={a.id}>
                    <PermissionCard
                      a={a}
                      templeId={id}
                      canRevoke={canAuthorise}
                      onChanged={async (msg, err) => {
                        setNotice(msg);
                        setError(err);
                        await load();
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {canAuthorise && mode !== "DEMO" && (
          <RecordForm
            templeId={id}
            onRecorded={async () => {
              setError(null);
              setNotice(t("pilot.form.recorded"));
              await load();
            }}
          />
        )}
      </div>
    </>
  );
}

function PermissionCard({
  a,
  templeId,
  canRevoke,
  onChanged,
}: {
  a: TempleAuthorisation;
  templeId: string;
  canRevoke: boolean;
  onChanged: (notice: string | null, error: string | null) => Promise<void>;
}) {
  const [revoking, setRevoking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function revoke(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await api.POST("/v1/admin/temples/{id}/authorisations/{authId}/revoke", {
        params: { path: { id: templeId, authId: a.id } },
        body: { reason: reason.trim() },
      });
      if (data) {
        setRevoking(false);
        await onChanged(t("pilot.revoked"), null);
      } else await onChanged(null, problemMessage(error));
    } catch {
      await onChanged(null, t("common.networkError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{t(`pilot.scope.${a.scope}`)}</h3>
        <Badge tone={stateTone[a.state]}>{t(`pilot.state.${a.state}`)}</Badge>
      </div>
      <p className="text-sm">
        {t("pilot.signedBy", { name: a.signatoryName, role: a.signatoryRole, date: formatDate(a.signedOn) })}
      </p>
      <p className="text-sm">
        {a.validUntil ? t("pilot.validUntil", { date: formatDate(a.validUntil) }) : t("pilot.noEnd")}
      </p>
      <p className="text-sm">{t("pilot.document", { ref: a.documentRef })}</p>
      {a.notes && <p className="text-sm text-text-muted">{a.notes}</p>}
      <p className="text-xs text-text-muted">
        {t("pilot.recordedBy", { who: a.recordedBy ?? "—", date: formatDateTime(a.recordedAt) })}
      </p>
      {a.revokedAt && (
        <p className="text-sm text-text-muted">
          {t("pilot.revokedNote", { date: formatDateTime(a.revokedAt), reason: a.revokeReason ?? "" })}
        </p>
      )}
      {canRevoke && !a.revokedAt && !revoking && (
        <div>
          <Button variant="secondary" onClick={() => setRevoking(true)}>
            {t("pilot.revoke")}
          </Button>
        </div>
      )}
      {revoking && (
        <form onSubmit={revoke} className="flex flex-col gap-2">
          <TextField
            label={t("pilot.revokeReason")}
            required
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" variant="danger" loading={busy}>
              {t("pilot.revokeConfirm")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setRevoking(false)}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function RecordForm({ templeId, onRecorded }: { templeId: string; onRecorded: () => Promise<void> }) {
  const [scope, setScope] = useState<AuthorisationScope>("BOOKING");
  const [signatoryName, setName] = useState("");
  const [signatoryRole, setRole] = useState("");
  const [documentRef, setDoc] = useState("");
  const [signedOn, setSignedOn] = useState(istToday());
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data, error: err } = await api.POST("/v1/admin/temples/{id}/authorisations", {
        params: { path: { id: templeId } },
        body: {
          scope,
          signatoryName,
          signatoryRole,
          documentRef,
          signedOn,
          validUntil: validUntil || null,
          notes: notes.trim() || null,
        },
      });
      if (!data) return setError(problemMessage(err));
      setName("");
      setRole("");
      setDoc("");
      setValidUntil("");
      setNotes("");
      await onRecorded();
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 self-start">
      <h2 className="text-lg font-semibold">{t("pilot.form.title")}</h2>
      {error && <Alert tone="error">{error}</Alert>}
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SelectField
          label={t("pilot.form.scope")}
          value={scope}
          onChange={(e) => setScope(e.target.value as AuthorisationScope)}
        >
          {AuthorisationScope.options.map((s) => (
            <option key={s} value={s}>
              {t(`pilot.scope.${s}`)}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t("pilot.form.signatoryName")}
          required
          maxLength={160}
          value={signatoryName}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label={t("pilot.form.signatoryRole")}
          required
          maxLength={160}
          value={signatoryRole}
          onChange={(e) => setRole(e.target.value)}
        />
        <TextField
          label={t("pilot.form.documentRef")}
          help={t("pilot.form.documentRefHelp")}
          required
          maxLength={300}
          value={documentRef}
          onChange={(e) => setDoc(e.target.value)}
        />
        <TextField
          label={t("pilot.form.signedOn")}
          type="date"
          required
          max={istToday()}
          value={signedOn}
          onChange={(e) => setSignedOn(e.target.value)}
        />
        <TextField
          label={t("pilot.form.validUntil")}
          type="date"
          min={signedOn}
          value={validUntil}
          onChange={(e) => setValidUntil(e.target.value)}
        />
        <TextAreaField
          label={t("pilot.form.notes")}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <Button type="submit" loading={busy}>
          {t("pilot.form.submit")}
        </Button>
      </form>
    </Card>
  );
}

export default function PermissionsPage() {
  return (
    <AppShell>
      <Permissions />
    </AppShell>
  );
}
