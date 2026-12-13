import { z } from "zod";

/** How a temple relates to the platform (COMPETITIVE_LANDSCAPE §4). */
export const BookingMode = z.enum(["NATIVE", "EXTERNAL_OFFICIAL", "INFO_ONLY", "DEMO"]);
export type BookingMode = z.infer<typeof BookingMode>;

export const TempleRole = z.enum([
  "temple_admin",
  "temple_manager",
  "ops_officer",
  "gate_staff",
  "content_editor",
  "viewer",
]);
export type TempleRole = z.infer<typeof TempleRole>;

export const PlatformRole = z.enum(["platform_admin", "content_reviewer", "support_agent"]);
export type PlatformRole = z.infer<typeof PlatformRole>;

export const SupportedLocale = z.enum(["en", "hi", "ta", "te"]);
export type SupportedLocale = z.infer<typeof SupportedLocale>;
