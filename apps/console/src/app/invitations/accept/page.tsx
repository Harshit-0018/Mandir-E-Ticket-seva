"use client";

import { Alert, Button, Card, Spinner } from "@mds/ui-web";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { problemMessage } from "@/lib/errors";
import { t } from "@/lib/i18n";
import { useSession } from "@/lib/session";

type View =
  | { kind: "working" }
  | { kind: "missing" }
  | { kind: "done"; templeId: string; role: string }
  | { kind: "error"; message: string };

/**
 * The token travels in the URL fragment (#token=…), which browsers never send to servers,
 * so it does not appear in access logs. Signed-out users sign in and come back here.
 */
export default function AcceptInvitationPage() {
  const router = useRouter();
  const { state, refresh } = useSession();
  const [view, setView] = useState<View>({ kind: "working" });
  const started = useRef(false);

  useEffect(() => {
    if (state.status === "loading") return;
    // The first token in the fragment. Client-side navigation can repeat a fragment ("#token=a#token=a"),
    // so take exactly one token and nothing after it.
    const token = /(?:^|[#&])token=([A-Za-z0-9_-]+)/.exec(window.location.hash)?.[1] ?? null;
    if (!token) return setView({ kind: "missing" });
    if (state.status === "signedOut") {
      const next = encodeURIComponent(`/invitations/accept#token=${token}`);
      router.replace(`/sign-in?next=${next}`);
      return;
    }
    if (state.status !== "ready" || started.current) return;
    started.current = true;
    void (async () => {
      try {
        const { data, error } = await api.POST("/v1/invitations/accept", { body: { token } });
        if (!data) return setView({ kind: "error", message: problemMessage(error) });
        history.replaceState(null, "", window.location.pathname); // drop the token from the address bar
        await refresh();
        setView({ kind: "done", templeId: data.templeId, role: data.role });
      } catch {
        setView({ kind: "error", message: t("common.networkError") });
      }
    })();
  }, [state.status, router, refresh]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-12">
      <Card className="flex flex-col gap-4">
        <h1 className="text-xl font-semibold">{t("invite.title")}</h1>
        {view.kind === "working" && <Spinner label={t("invite.accepting")} />}
        {view.kind === "missing" && <Alert tone="error">{t("invite.missingToken")}</Alert>}
        {view.kind === "error" && <Alert tone="error">{view.message}</Alert>}
        {view.kind === "done" && (
          <>
            <Alert tone="success">{t("invite.accepted", { role: t(`role.${view.role as "viewer"}`) })}</Alert>
            <Button onClick={() => router.push(`/temples/${view.templeId}/members`)}>
              {t("invite.goToWorkspace")}
            </Button>
          </>
        )}
      </Card>
    </main>
  );
}
