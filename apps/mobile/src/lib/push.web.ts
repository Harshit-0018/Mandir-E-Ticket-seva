import type { Locale } from "@mds/i18n";

/** Web build of the app: push notifications are not available (ADR-041), so nothing is shown or sent. */
export type EnableResult = "ON" | "DENIED" | "UNAVAILABLE";
export const pushProjectId = (): string | null => null;
export const pushSupported = (): boolean => false;
export const pushEnabledToken = (): Promise<string | null> => Promise.resolve(null);
export const enablePush = (_locale: Locale): Promise<EnableResult> => Promise.resolve("UNAVAILABLE");
export const disablePush = (): Promise<void> => Promise.resolve();
export const refreshPushLanguage = (_locale: Locale): Promise<void> => Promise.resolve();
