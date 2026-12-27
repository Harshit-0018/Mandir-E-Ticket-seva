import { AlertRefresh } from "@/components/alert-refresh";
import { DiscoveryProvider } from "@/components/discovery";
// Only the weights the app uses (the packages' index would bundle every weight).
import DMSans_400Regular from "@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf";
import DMSans_500Medium from "@expo-google-fonts/dm-sans/500Medium/DMSans_500Medium.ttf";
import DMSans_600SemiBold from "@expo-google-fonts/dm-sans/600SemiBold/DMSans_600SemiBold.ttf";
import DMSans_700Bold from "@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf";
import Hind_400Regular from "@expo-google-fonts/hind/400Regular/Hind_400Regular.ttf";
import Hind_500Medium from "@expo-google-fonts/hind/500Medium/Hind_500Medium.ttf";
import Hind_600SemiBold from "@expo-google-fonts/hind/600SemiBold/Hind_600SemiBold.ttf";
import Hind_700Bold from "@expo-google-fonts/hind/700Bold/Hind_700Bold.ttf";
import Newsreader_500Medium from "@expo-google-fonts/newsreader/500Medium/Newsreader_500Medium.ttf";
import Newsreader_600SemiBold from "@expo-google-fonts/newsreader/600SemiBold/Newsreader_600SemiBold.ttf";
import Newsreader_700Bold from "@expo-google-fonts/newsreader/700Bold/Newsreader_700Bold.ttf";
import NotoSerifDevanagari_500Medium from "@expo-google-fonts/noto-serif-devanagari/500Medium/NotoSerifDevanagari_500Medium.ttf";
import NotoSerifDevanagari_600SemiBold from "@expo-google-fonts/noto-serif-devanagari/600SemiBold/NotoSerifDevanagari_600SemiBold.ttf";
import NotoSerifDevanagari_700Bold from "@expo-google-fonts/noto-serif-devanagari/700Bold/NotoSerifDevanagari_700Bold.ttf";
import NotoSerifTamil_500Medium from "@expo-google-fonts/noto-serif-tamil/500Medium/NotoSerifTamil_500Medium.ttf";
import NotoSerifTamil_600SemiBold from "@expo-google-fonts/noto-serif-tamil/600SemiBold/NotoSerifTamil_600SemiBold.ttf";
import NotoSerifTamil_700Bold from "@expo-google-fonts/noto-serif-tamil/700Bold/NotoSerifTamil_700Bold.ttf";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PushHandler } from "@/components/push-handler";
import { Welcome } from "@/components/welcome";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { SessionProvider } from "@/lib/session";
import { markFontsReady, useColors, withFont } from "@/lib/theme";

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

export default function RootLayout() {
  const [loaded, error] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    Newsreader_500Medium,
    Newsreader_600SemiBold,
    Newsreader_700Bold,
    NotoSerifDevanagari_500Medium,
    NotoSerifDevanagari_600SemiBold,
    NotoSerifDevanagari_700Bold,
    NotoSerifTamil_500Medium,
    NotoSerifTamil_600SemiBold,
    NotoSerifTamil_700Bold,
    Hind_400Regular,
    Hind_500Medium,
    Hind_600SemiBold,
    Hind_700Bold,
  });
  if (loaded) markFontsReady();
  // A moment on first start; if the fonts cannot load, the app carries on with the system font.

  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <DiscoveryProvider>
            {(loaded || error) && (
              <>
                <StatusBar style="auto" />
                <Navigator />
                <PushHandler />
                <AlertRefresh />
                <Welcome />
              </>
            )}
          </DiscoveryProvider>
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
