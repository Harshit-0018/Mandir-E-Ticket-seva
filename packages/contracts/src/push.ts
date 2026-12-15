import { z } from "zod";
import { SupportedLocale } from "./domain-enums.js";

/** Expo push token, as returned by expo-notifications' getExpoPushTokenAsync. */
export const ExpoPushToken = z
  .string()
  .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/, "Expo push token");

export const RegisterPushDevice = z
  .object({
    token: ExpoPushToken,
    platform: z.enum(["android", "ios"]),
    locale: SupportedLocale.default("en"),
  })
  .strict();
export type RegisterPushDevice = z.infer<typeof RegisterPushDevice>;

export const UnregisterPushDevice = z.object({ token: ExpoPushToken }).strict();
export type UnregisterPushDevice = z.infer<typeof UnregisterPushDevice>;

/** What a notification opens in the app when tapped. */
export const PushData = z.object({
  kind: z.enum([
    "BOOKING_CONFIRMED",
    "BOOKING_CANCELLED",
    "BOOKING_REMINDER",
    "WAITLIST_OFFER",
    "CROWD_ALERT",
    "EMERGENCY",
    "CROWD_LOW",
  ]),
  /** App route, e.g. /bookings/AB12CD, /book?slot=…&hold=… or /temples/{slug} (crowd alerts, R3) */
  path: z.string().startsWith("/"),
});
export type PushData = z.infer<typeof PushData>;
