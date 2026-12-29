import { AlertRefresh } from "@/components/alert-refresh";
import { DiscoveryProvider } from "@/components/discovery";

import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PushHandler } from "@/components/push-handler";
import { Welcome } from "@/components/welcome";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { SessionProvider } from "@/lib/session";
import { useColors, withFont } from "@/lib/theme";

import { useReducedMotion } from "@/lib/motion";
function Navigator() {
  const reduced = useReducedMotion();
  const c = useColors();
  const { t } = useI18n();
  return (
    <Stack
      screenOptions={{
        animation: reduced ? "none" : "fade_from_bottom",
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        headerShadowVisible: true,
        headerTitleStyle: withFont({ fontWeight: "600", fontSize: 20 }, "display"),
        contentStyle: { backgroundColor: c.background },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t("app.name") }} />
      <Stack.Screen name="temples/[slug]" options={{ title: t("app.temple") }} />
      <Stack.Screen name="book" options={{ title: t("book.title") }} />
      <Stack.Screen name="circle" options={{ title: t("circle.title") }} />
      <Stack.Screen name="alerts" options={{ title: t("alerts.title") }} />
      <Stack.Screen name="passport" options={{ title: t("passport.title") }} />
      <Stack.Screen name="my-yatra" options={{ title: t("yatra.title") }} />
      <Stack.Screen name="trip" options={{ title: t("trip.nav") }} />
      <Stack.Screen name="auth" options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="payment" options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="best-time/[slug]" options={{ title: t("bestTime.crumb") }} />
      <Stack.Screen name="crowd/[slug]" options={{ title: t("outlook.title") }} />
      <Stack.Screen name="bookings/[ref]" options={{ title: t("app.booking") }} />
      <Stack.Screen name="scanner" options={{ title: t("scan.title") }} />
      <Stack.Screen name="sign-in" options={{ title: t("signin.title"), presentation: "modal" }} />
    </Stack>
  );
}

function Startup({ children }: { children: React.ReactNode }) {
  return useI18n().ready ? children : null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <DiscoveryProvider>
            <Startup>
              <>
                <StatusBar style="auto" />
                <Navigator />
                <PushHandler />
                <AlertRefresh />
                <Welcome />
              </>
            </Startup>
          </DiscoveryProvider>
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
