import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, Text, View } from "react-native";
import { TempleIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n";
import { space, useColors, withFont } from "@/lib/theme";

const SHOW_MS = 1800;
const FADE_MS = 350;

/** Automated browsers (the web build's end-to-end tests) skip the greeting so nothing waits on it. */
function automated(): boolean {
  return Platform.OS === "web" && typeof navigator !== "undefined" && navigator.webdriver === true;
}

/**
 * A short greeting each time the app opens: "Har Har Mahadev" and a word of thanks, then it fades away
 * on its own. A tap skips it.
 */
export function Welcome() {
  const c = useColors();
  const { t } = useI18n();
  const [shown, setShown] = useState(() => !automated());
  const fade = useRef(new Animated.Value(0)).current;
  const done = useRef(false);

  const close = () => {
    if (done.current) return;
    done.current = true;
    Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: Platform.OS !== "web" }).start(
      () => setShown(false),
    );
  };

  useEffect(() => {
    if (!shown) return;
    let reduce = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((r) => (reduce = r));
    Animated.timing(fade, { toValue: 1, duration: 450, useNativeDriver: Platform.OS !== "web" }).start();
    const timer = setTimeout(() => (reduce ? setShown(false) : close()), SHOW_MS);
    return () => clearTimeout(timer);
    // Runs once, on opening.
  }, []);

  if (!shown) return null;
  return (
    <Animated.View
      testID="welcome"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: c.background,
        opacity: fade,
        zIndex: 100,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("app.welcomeContinue")}
        onPress={close}
        style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl, gap: space.lg }}
      >
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 44,
            backgroundColor: c.accentSoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <TempleIcon color={c.primary} size={48} />
        </View>
        <View style={{ width: 36, height: 2, backgroundColor: c.accent }} />
        <Text
          accessibilityRole="header"
          style={withFont(
            { color: c.primary, fontSize: 38, lineHeight: 50, fontWeight: "700", textAlign: "center" },
            "display",
          )}
        >
          {t("app.welcomeSlogan")}
        </Text>
        <Text
          style={withFont({
            color: c.textMuted,
            fontSize: 17,
            lineHeight: 25,
            textAlign: "center",
            maxWidth: 320,
          })}
        >
          {t("app.welcomeThanks")}
        </Text>
        <Text
          style={withFont({ color: c.text, fontSize: 15, fontWeight: "600", marginTop: space.md }, "display")}
        >
          {t("app.name")}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
