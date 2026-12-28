import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { NextVisit } from "@/components/home-header";
import { SavedRoute } from "@/components/offline";
import { passportKey } from "@mds/contracts";
import { store } from "@/lib/storage";
import { Card, Screen, Button, Heading, Small } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { space, useColors } from "@/lib/theme";
export default function MyYatra() {
  const { t } = useI18n(),
    { session } = useSession(),
    c = useColors();
  const [privacy, setPrivacy] = useState<"idle" | "confirm" | "cleared" | "failedClear">("idle");
  const [clearing, setClearing] = useState(false);
  async function clearLocal() {
    setClearing(true);
    const result = await Promise.allSettled([store.remove("mds.route.v1"), store.remove(passportKey)]);
    setPrivacy(result.every((r) => r.status === "fulfilled") ? "cleared" : "failedClear");
    refresh((n) => n + 1);
    setClearing(false);
  }
  const [revision, refresh] = useState(0);
  return (
    <Screen testID="my-yatra" refreshing={false} onRefresh={() => refresh((n) => n + 1)}>
      <Small>{t("yatra.lead")}</Small>
      <View style={{ gap: space.sm, borderLeftWidth: 3, borderColor: c.primary, paddingLeft: space.md }}>
        <Heading level={2}>{t("app.nextVisit")}</Heading>
        {session.status === "signed-out" ? (
          <Button label={t("bookings.signInToSee")} onPress={() => router.push("/sign-in")} />
        ) : (
          <NextVisit revision={revision} dashboard />
        )}
      </View>
      <Button label={t("trip.smart.name")} onPress={() => router.push("/trip")} />
      <Button kind="secondary" label={t("passport.title")} onPress={() => router.push("/passport")} />
      <SavedRoute plan={null} dashboard key={revision} />
      <Button kind="secondary" label={t("account.myBookings")} onPress={() => router.navigate("/bookings")} />
      <Button
        kind="secondary"
        label={t("yatra.askNarad")}
        onPress={() => router.navigate({ pathname: "/narad", params: { yatra: "1" } })}
      />
      <Card>
        <Heading level={2}>{t("yatra.shared")}</Heading>
        <Small>
          {privacy === "confirm"
            ? t("yatra.confirmClear")
            : privacy === "idle"
              ? t("yatra.retained")
              : t(privacy === "cleared" ? "yatra.cleared" : "yatra.failedClear")}
        </Small>
        {privacy === "confirm" ? (
          <>
            <Button
              kind="secondary"
              disabled={clearing}
              label={t("common.cancel")}
              onPress={() => setPrivacy("idle")}
            />
            <Button busy={clearing} label={t("yatra.clearBoth")} onPress={() => void clearLocal()} />
          </>
        ) : (
          <Button kind="secondary" label={t("yatra.clear")} onPress={() => setPrivacy("confirm")} />
        )}
      </Card>
    </Screen>
  );
}
