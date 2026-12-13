import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable } from "react-native";
import { MicIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n";
import { useColors } from "@/lib/theme";

const LANG = { en: "en-IN", hi: "hi-IN", ta: "ta-IN", te: "te-IN" } as const;

/**
 * Narad ji's microphone: the phone's own speech service turns the question into text, which appears in the
 * question box as it is heard and is sent when the person stops speaking. No audio reaches our server.
 */
export function VoiceButton({
  disabled,
  onText,
  onFinal,
  onProblem,
}: {
  disabled: boolean;
  onText: (text: string) => void;
  onFinal: (text: string) => void;
  onProblem: (message: string) => void;
}) {
  const c = useColors();
  const { t, locale } = useI18n();
  const [listening, setListening] = useState(false);
  const [available] = useState(() => {
    try {
      return ExpoSpeechRecognitionModule.isRecognitionAvailable();
    } catch {
      return false;
    }
  });
  const pulse = useRef(new Animated.Value(1)).current;
  const heard = useRef("");

  useEffect(() => {
    if (!listening) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.15, duration: 500, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 500, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulse]);

  useSpeechRecognitionEvent("start", () => setListening(true));
  useSpeechRecognitionEvent("end", () => {
    setListening(false);
    const text = heard.current.trim();
    heard.current = "";
    if (text) onFinal(text);
  });
  useSpeechRecognitionEvent("result", (e) => {
    const text = e.results[0]?.transcript ?? "";
    heard.current = text;
    onText(text);
  });
  useSpeechRecognitionEvent("error", (e) => {
    setListening(false);
    heard.current = "";
    if (e.error === "not-allowed") onProblem(t("narad.voiceDenied"));
    else if (e.error !== "aborted" && e.error !== "no-speech") onProblem(t("narad.voiceFailed"));
  });

  if (!available) return null;

  async function toggle() {
    if (listening) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) return onProblem(t("narad.voiceDenied"));
    heard.current = "";
    ExpoSpeechRecognitionModule.start({ lang: LANG[locale], interimResults: true, continuous: false });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={listening ? t("narad.voiceStop") : t("narad.voice")}
      accessibilityState={{ disabled, selected: listening }}
      disabled={disabled}
      onPress={() => void toggle()}
      hitSlop={4}
    >
      <Animated.View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: listening ? c.primary : c.accentSoft,
          opacity: disabled ? 0.4 : 1,
          transform: [{ scale: pulse }],
        }}
      >
        <MicIcon color={listening ? c.onPrimary : c.primary} />
      </Animated.View>
    </Pressable>
  );
}
