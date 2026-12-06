import { useEffect, useState } from "react";
import { Body, Button, Card, Heading, Notice } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { disablePush, enablePush, pushEnabledToken, pushSupported } from "@/lib/push";

/** Booking notifications on this phone (R2, ADR-041). Not shown where push cannot work. */
export function NotificationsCard() {
  const { t, locale } = useI18n();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    void pushEnabledToken().then((tok) => setOn(Boolean(tok)));
  }, []);

  if (!pushSupported() || on === null) return null;

  async function toggle() {
    setBusy(true);
    setProblem(null);
    try {
      if (on) {
        await disablePush();
        setOn(false);
      } else {
        const r = await enablePush(locale);
        if (r === "ON") setOn(true);
        else setProblem(r === "DENIED" ? t("app.notifyDenied") : t("app.notifyFailed"));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card testID="notifications-card">
      <Heading level={2}>{t("app.notifyTitle")}</Heading>
      <Body muted>{t("app.notifyBody")}</Body>
      {on && <Body>{t("app.notifyIsOn")}</Body>}
      {problem && <Notice tone="error">{problem}</Notice>}
      <Button
        kind={on ? "secondary" : "primary"}
        label={on ? t("app.notifyOff") : t("app.notifyOn")}
        busy={busy}
        onPress={() => void toggle()}
      />
    </Card>
  );
}
