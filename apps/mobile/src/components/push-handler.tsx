import * as Notifications from "expo-notifications";
import { type Href, router } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

if (Platform.OS !== "web") {
  // Show booking notifications even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
  });
}

/** Opens the booking (or waitlist offer) a tapped notification is about. */
export function PushHandler() {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (Platform.OS === "web" || !last) return;
    if (last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const path = (last.notification.request.content.data as { path?: unknown } | undefined)?.path;
    // Only our own app routes, never a link from elsewhere.
    if (
      typeof path === "string" &&
      /^\/(bookings\/[A-Z0-9]{6,20}|book\?slot=[0-9a-f-]{36}&hold=[0-9a-f-]{36})$/.test(path)
    )
      router.push(path as Href);
    void Notifications.clearLastNotificationResponseAsync();
  }, [last]);
  return null;
}
