import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { selectionAsync } from "expo-haptics";

export function selection() {
  if (Platform.OS !== "web") void selectionAsync().catch(() => undefined);
}
export function useReducedMotion() {
  const [reduced, set] = useState(true);
  useEffect(() => {
    let current = true;
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", set);
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (current) set(v);
      })
      .catch(() => undefined);
    return () => {
      current = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
