import type { OutlookLevel } from "@mds/contracts";
import { useCallback, useEffect, useState } from "react";
import { Text } from "react-native";
import { Button, Card, Notice } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { enablePush, pushEnabledToken, pushSupported } from "@/lib/push";
import { api, useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";

/**
 * "Notify me when crowd is low" (ADR-054): one push the first time today that this temple's crowd is
 * reported low (never from a forecast). Shown only where phone notifications work and the crowd is not
 * already low; turning it on also turns on notifications for this phone if needed.
 */
export function NotifyWhenLow({ slug, level }: { slug: string; level: OutlookLevel }) {
  const { t, locale } = useI18n();
  const { session } = useSession();
  const c = useColors();
  const [watching, setWatching] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null);
  const signedIn = session.status === "signed-in";

  const load = useCallback(async () => {
    if (!signedIn) return setWatching(false);
    const { data } = await api.GET("/v1/me/crowd-watches").catch(() => ({ data: undefined }));
    setWatching(!!data?.items.some((w) => w.templeSlug === slug));
  }, [signedIn, slug]);
  useEffect(() => {
    void load();
  }, [load]);

  if (!pushSupported() || !signedIn || watching === null) return null;
  if (level === "LOW" && !watching) return null;

  async function start() {
    setBusy(true);
    setMessage(null);
    try {
      if (!(await pushEnabledToken())) {
        const r = await enablePush(locale);
        if (r !== "ON") {
          setMessage({
            tone: "error",
            text: t(r === "DENIED" ? "outlook.notifyDenied" : "outlook.notifyFailed"),
          });
          return;
        }
      }
      const { data, error } = await api.POST("/v1/me/crowd-watches", { body: { templeSlug: slug } });
      if (data) setWatching(true);
      else
        setMessage({
          tone: "error",
          text:
            (error as { code?: string } | undefined)?.code === "CROWD_WATCH_LIMIT"
              ? t("outlook.notifyLimit")
              : t("outlook.notifyFailed"),
        });
    } catch {
      setMessage({ tone: "error", text: t("outlook.notifyFailed") });
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      await api.DELETE("/v1/me/crowd-watches/{slug}", { params: { path: { slug } } });
      setWatching(false);
    } catch {
      setMessage({ tone: "error", text: t("outlook.notifyFailed") });
    } finally {
      setBusy(false);
    }
  }

  return watching ? (
    <Card>
      <Text testID="notify-low-on" style={{ color: c.text, fontSize: 16 }}>
        {t("outlook.notifyOn")}
      </Text>
      <Button kind="secondary" label={t("outlook.notifyStop")} busy={busy} onPress={() => void stop()} />
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </Card>
  ) : (
    <>
      <Button
        kind="secondary"
        label={`🔔 ${t("outlook.notifyLow")}`}
        busy={busy}
        onPress={() => void start()}
      />
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </>
  );
}
