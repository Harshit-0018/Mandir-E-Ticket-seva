"use client";

import { ASSIGNABLE_TEMPLE_ROLES, type MemberList, type TempleRole, templeRoleAllows } from "@mds/contracts";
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
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

const dateFmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

function Members() {
  const { templeId } = useParams<{ templeId: string }>();
  const { state } = useSession();
  const me = state.status === "ready" ? state.me : null;
  const membership = me?.memberships.find((m) => m.templeId === templeId);
  const canManage = membership ? templeRoleAllows(membership.role, "members.manage") : false;

  const [data, setData] = useState<MemberList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TempleRole>("viewer");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: d, error: err } = await api.GET("/v1/temples/{templeId}/members", {
      params: { path: { templeId } },
    });
    if (d) setData(d);
    else setError(problemMessage(err));
  }, [templeId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(
    key: string,
    action: () => Promise<{ error?: unknown; response: Response }>,
    success: string,
  ) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const { error: err, response } = await action();
      if (!response.ok) return setError(problemMessage(err));
      setNotice(success);
      await load();
    } catch {
      setError(t("common.networkError"));
    } finally {
      setBusy(null);
    }
  }

  function invite(e: FormEvent) {
    e.preventDefault();
    const email = inviteEmail.trim().toLowerCase();
    void run(
      "invite",
      () =>
        api.POST("/v1/temples/{templeId}/invitations", {
          params: { path: { templeId } },
          body: { email, role: inviteRole },
        }),
      t("members.inviteSent", { email }),
    ).then(() => setInviteEmail(""));
  }

  const update = (membershipId: string, body: { role?: TempleRole; status?: "ACTIVE" | "SUSPENDED" }) =>
    run(
      membershipId,
      () =>
        api.PATCH("/v1/temples/{templeId}/members/{membershipId}", {
          params: { path: { templeId, membershipId } },
          body,
        }),
      t("members.updated"),
    );

  return (
    <>
      <PageHeader
        title={`${t("members.title")}${membership ? ` · ${membership.templeName}` : ""}`}
        help={t("members.subtitle")}
        helpLabel={t("console.howItWorks")}
      />
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {!data ? (
        !error && <Spinner label={t("common.loading")} />
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-border bg-surface" tabIndex={0}>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted text-text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("members.email")}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("members.role")}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("members.status")}
                </th>
                {canManage && (
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("members.actions")}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {data.members.map((m) => {
                const isMe = m.userId === me?.id;
                return (
                  <tr key={m.membershipId} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <span className="font-medium">{m.email}</span>{" "}
                      {isMe && <span className="text-text-muted">{t("members.you")}</span>}
                      {m.name && <div className="text-text-muted">{m.name}</div>}
                    </td>
                    <td className="px-4 py-3">
                      {canManage ? (
                        <select
                          aria-label={t("members.changeRole", { email: m.email })}
                          className="min-h-10 rounded-md border border-border bg-surface px-2"
                          value={m.role}
                          disabled={busy === m.membershipId}
                          onChange={(e) =>
                            void update(m.membershipId, { role: e.target.value as TempleRole })
                          }
                        >
                          {ASSIGNABLE_TEMPLE_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {t(`role.${r}`)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        t(`role.${m.role}`)
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={m.status === "ACTIVE" ? "success" : "warning"}>
                        {t(`status.${m.status}`)}
                      </Badge>
                    </td>
                    {canManage && (
                      <td className="px-4 py-3">
                        {!isMe && (
                          <Button
                            size="sm"
                            variant={m.status === "ACTIVE" ? "danger" : "secondary"}
                            loading={busy === m.membershipId}
                            onClick={() =>
                              void update(m.membershipId, {
                                status: m.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                              })
                            }
                          >
                            {m.status === "ACTIVE" ? t("members.suspend") : t("members.reactivate")}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {canManage && data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="flex flex-col gap-4">
            <div>
              <h2 className="text-lg font-semibold">{t("members.invite")}</h2>
              <p className="text-sm text-text-muted">{t("members.inviteHelp")}</p>
            </div>
            <form onSubmit={invite} className="flex flex-col gap-4">
              <TextField
                label={t("members.email")}
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
              />
              <SelectField
                label={t("members.role")}
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as TempleRole)}
              >
                {ASSIGNABLE_TEMPLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`role.${r}`)}
                  </option>
                ))}
              </SelectField>
              <Button type="submit" loading={busy === "invite"}>
                {t("members.sendInvite")}
              </Button>
            </form>
          </Card>

          <Card className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">{t("members.pending")}</h2>
            {data.invitations.length === 0 ? (
              <EmptyState>{t("members.noPending")}</EmptyState>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {data.invitations.map((i) => (
                  <li key={i.invitationId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <div className="font-medium">{i.email}</div>
                      <div className="text-sm text-text-muted">
                        {t(`role.${i.role}`)} ·{" "}
                        {t("members.expires", { date: dateFmt.format(new Date(i.expiresAt)) })}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busy === i.invitationId}
                      onClick={() =>
                        void run(
                          i.invitationId,
                          () =>
                            api.DELETE("/v1/temples/{templeId}/invitations/{invitationId}", {
                              params: { path: { templeId, invitationId: i.invitationId } },
                            }),
                          t("members.revoked", { email: i.email }),
                        )
                      }
                    >
                      {t("members.revoke")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

export default function MembersPage() {
  return (
    <AppShell>
      <Members />
    </AppShell>
  );
}
