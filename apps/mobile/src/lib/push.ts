import type { Locale } from "@mds/i18n";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "./session";
import { store } from "./storage";

/** The Expo push token this phone registered with our server, if notifications are on. */
const TOKEN_KEY = "push.token";

/**
 * Push needs the app's Expo project id (set once by `eas init`, ADR-041). Without it, or on the web, the
 * notifications option is not shown at all.
 */
export function pushProjectId(): string | null {
  const fromConfig = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas
    ?.projectId;
  return fromConfig ?? process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? null;
}

export function pushSupported(): boolean {
  return Platform.OS !== "web" && Boolean(pushProjectId());
}

export async function pushEnabledToken(): Promise<string | null> {
  return store.getJson<string>(TOKEN_KEY);
}

export type EnableResult = "ON" | "DENIED" | "UNAVAILABLE";

/** Asks permission, gets this phone's Expo token and registers it for the signed-in account. */
export async function enablePush(locale: Locale): Promise<EnableResult> {
  const projectId = pushProjectId();
  if (!projectId || Platform.OS === "web") return "UNAVAILABLE";
  if (Platform.OS === "android") {
    // Android 13+: the channel must exist before asking, or no permission prompt appears.
    await Notifications.setNotificationChannelAsync("default", {
      name: "Bookings",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return "DENIED";
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { response } = await api.POST("/v1/me/push-devices", {
      body: { token, platform: Platform.OS === "ios" ? "ios" : "android", locale },
    });
    if (response.status !== 204) return "UNAVAILABLE";
    await store.setJson(TOKEN_KEY, token);
    return "ON";
  } catch {
    return "UNAVAILABLE";
  }
}

/** Stops notifications to this phone (also on sign-out). Works offline for the phone; the server forgets it later. */
export async function disablePush(): Promise<void> {
  const token = await pushEnabledToken();
  if (!token) return;
  await store.remove(TOKEN_KEY);
  await api.POST("/v1/me/push-devices/unregister", { body: { token } }).catch(() => undefined);
}

/** After a language change, notifications follow the app's language. */
export async function refreshPushLanguage(locale: Locale): Promise<void> {
  const token = await pushEnabledToken();
  if (!token) return;
  await api
    .POST("/v1/me/push-devices", {
      body: { token, platform: Platform.OS === "ios" ? "ios" : "android", locale },
    })
    .catch(() => undefined);
}
