import { useEffect, useState } from "react";
import { Switch, View } from "react-native";
import { Body, Card, Heading, Notice, Small } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { remindersOn, remindersSupported, setRemindersOn, syncReminders } from "@/lib/reminders";
import { api } from "@/lib/session";
import { space, useColors } from "@/lib/theme";

/** Account tab: turn the on-phone darshan reminders on or off (on by default). */
export function RemindersCard() {
  const { t } = useI18n();
  const c = useColors();
  const [on, setOn] = useState<boolean | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    void remindersOn().then(setOn);
  }, []);

  if (!remindersSupported() || on === null) return null;

  async function toggle(next: boolean) {
    setOn(next);
    setDenied(false);
    await setRemindersOn(next);
    if (!next) return;
    const { data } = await api
      .GET("/v1/me/bookings", { params: { query: { when: "upcoming" } } })
      .catch(() => ({ data: undefined }));
    if (data && !(await syncReminders(data.items, t, { complete: true }))) setDenied(true);
  }

  return (
    <Card testID="reminders-card">
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Heading level={2}>{t("account.reminders")}</Heading>
          <Small>{t("account.remindersHelp")}</Small>
        </View>
        <Switch
          accessibilityLabel={t("account.reminders")}
          value={on}
          onValueChange={(v) => void toggle(v)}
          trackColor={{ true: c.primary, false: c.border }}
          thumbColor={c.surface}
        />
      </View>
      {denied && <Notice tone="error">{t("account.remindersDenied")}</Notice>}
      {on && !denied && <Body muted>{t("account.remindersOnNote")}</Body>}
    </Card>
  );
}
