import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PushHandler } from "@/components/push-handler";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { SessionProvider } from "@/lib/session";
import { useColors } from "@/lib/theme";

function Navigator() {
  const c = useColors();
  const { t } = useI18n();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.text,
        contentStyle: { backgroundColor: c.background },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t("app.name") }} />
      <Stack.Screen name="temples/[slug]" options={{ title: "" }} />
      <Stack.Screen name="book" options={{ title: t("book.title") }} />
      <Stack.Screen name="bookings/[ref]" options={{ title: t("app.booking") }} />
      <Stack.Screen name="scanner" options={{ title: t("scan.title") }} />
      <Stack.Screen name="sign-in" options={{ title: t("signin.title"), presentation: "modal" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <StatusBar style="auto" />
          <Navigator />
          <PushHandler />
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
