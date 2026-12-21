import { router } from "expo-router";
import { Card, Button, Heading, Small } from "./ui";
import { useI18n } from "@/lib/i18n";
export function RemindersCard() {
  const { t } = useI18n();
  return (
    <Card testID="reminders-card">
      <Heading level={2}>{t("account.reminders")}</Heading>
      <Small>{t("alerts.intro")}</Small>
      <Button kind="secondary" label={t("alerts.title")} onPress={() => router.push("/alerts")} />
    </Card>
  );
}
