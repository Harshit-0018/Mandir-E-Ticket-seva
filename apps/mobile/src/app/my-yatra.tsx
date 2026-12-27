import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { NextVisit } from "@/components/home-header";
import { SavedRoute } from "@/components/offline";
import { Screen, Button, Heading, Small } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { space, useColors } from "@/lib/theme";
export default function MyYatra() {
  const { t } = useI18n(),
    { session } = useSession(),
    c = useColors();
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
    </Screen>
  );
}
