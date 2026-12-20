import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";

/** Re-evaluate the IST day and countdown on return and at each minute boundary. */
export function useVisitTime() {
  const [now, setNow] = useState(Date.now);
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout>;
      const tick = () => {
        clearTimeout(timer);
        const n = Date.now();
        setNow(n);
        timer = setTimeout(tick, 60000 - (n % 60000));
      };
      tick();
      const listener = AppState.addEventListener("change", (state) => {
        if (state === "active") tick();
        else clearTimeout(timer);
      });
      return () => {
        clearTimeout(timer);
        listener.remove();
      };
    }, []),
  );
  return now;
}
