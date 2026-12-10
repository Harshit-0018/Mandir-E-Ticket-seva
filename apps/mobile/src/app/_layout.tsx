// Only the weights the app uses (the packages' index would bundle every weight).
import Baloo2_600SemiBold from "@expo-google-fonts/baloo-2/600SemiBold/Baloo2_600SemiBold.ttf";
import Baloo2_700Bold from "@expo-google-fonts/baloo-2/700Bold/Baloo2_700Bold.ttf";
import Baloo2_800ExtraBold from "@expo-google-fonts/baloo-2/800ExtraBold/Baloo2_800ExtraBold.ttf";
import Hind_400Regular from "@expo-google-fonts/hind/400Regular/Hind_400Regular.ttf";
import Hind_500Medium from "@expo-google-fonts/hind/500Medium/Hind_500Medium.ttf";
import Hind_600SemiBold from "@expo-google-fonts/hind/600SemiBold/Hind_600SemiBold.ttf";
import Hind_700Bold from "@expo-google-fonts/hind/700Bold/Hind_700Bold.ttf";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PushHandler } from "@/components/push-handler";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { SessionProvider } from "@/lib/session";
import { markFontsReady, useColors, withFont } from "@/lib/theme";

function Navigator() {
  const c = useColors();
  const { t } = useI18n();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.brand },
        headerTintColor: c.onBrand,
        headerTitleStyle: withFont({ fontWeight: "700", fontSize: 20 }, "display"),
        contentStyle: { backgroundColor: c.background },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t("app.name") }} />
      <Stack.Screen name="temples/[slug]" options={{ title: "" }} />
      <Stack.Screen name="book" options={{ title: t("book.title") }} />
      <Stack.Screen name="trip" options={{ title: t("trip.nav") }} />
      <Stack.Screen name="auth" options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="payment" options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="best-time/[slug]" options={{ title: t("bestTime.crumb") }} />
      <Stack.Screen name="bookings/[ref]" options={{ title: t("app.booking") }} />
      <Stack.Screen name="scanner" options={{ title: t("scan.title") }} />
      <Stack.Screen name="sign-in" options={{ title: t("signin.title"), presentation: "modal" }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Baloo2_600SemiBold,
    Baloo2_700Bold,
    Baloo2_800ExtraBold,
    Hind_400Regular,
    Hind_500Medium,
    Hind_600SemiBold,
    Hind_700Bold,
  });
  if (loaded) markFontsReady();
  // A moment on first start; if the fonts cannot load, the app carries on with the system font.
  if (!loaded && !error) return null;
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <StatusBar style="light" />
          <Navigator />
          <PushHandler />
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
