import type { Locale } from "@mds/i18n";
import { loadAsync } from "expo-font";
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

export const faces: Record<Locale, Record<string, number>> = {
  en: {
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    Newsreader_500Medium,
    Newsreader_600SemiBold,
    Newsreader_700Bold,
  },
  hi: {
    Hind_400Regular,
    Hind_500Medium,
    Hind_600SemiBold,
    Hind_700Bold,
    NotoSerifDevanagari_500Medium,
    NotoSerifDevanagari_600SemiBold,
    NotoSerifDevanagari_700Bold,
  },
  ta: { NotoSerifTamil_500Medium, NotoSerifTamil_600SemiBold, NotoSerifTamil_700Bold },
  te: {},
};
// Keep all assets in the APK for offline language changes. Register only the selected script.
const loaded = new Map<Locale, Promise<boolean>>();
export function loadLanguageFonts(locale: Locale) {
  const existing = loaded.get(locale);
  if (existing) return existing;
  const request = Promise.resolve()
    .then(() => loadAsync(faces[locale]))
    .then(() => true)
    .catch(() => {
      loaded.delete(locale);
      return false;
    });
  loaded.set(locale, request);
  return request;
}
