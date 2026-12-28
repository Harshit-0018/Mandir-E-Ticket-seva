import { CircleExport } from "./circle.js";
import { DemoQueueRecord } from "./demo-queue.js";
import { z } from "zod";
import { BookingMode, PlatformRole, SupportedLocale, TempleRole } from "./domain-enums.js";

export const Email = z
  .email()
  .max(254)
  .transform((e) => e.trim().toLowerCase());

export const MembershipSummary = z.object({
  membershipId: z.uuid(),
  templeId: z.uuid(),
  templeSlug: z.string(),
  templeName: z.string(),
  bookingMode: BookingMode,
  role: TempleRole,
});
export type MembershipSummary = z.infer<typeof MembershipSummary>;

export const MeResponse = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  preferredLocale: SupportedLocale,
  platformRoles: z.array(PlatformRole),
  memberships: z.array(MembershipSummary),
});
export type MeResponse = z.infer<typeof MeResponse>;

export const UpdateMeBody = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    preferredLocale: SupportedLocale.optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: "Provide at least one field" });
export type UpdateMeBody = z.infer<typeof UpdateMeBody>;

/** Account deletion (DPDP right to erasure, ADR-033): the caller types DELETE to confirm. */
export const DeleteAccountBody = z.object({ confirm: z.literal("DELETE") }).strict();
export type DeleteAccountBody = z.infer<typeof DeleteAccountBody>;

/** Booking as included in a personal data export. */
export const ExportedBooking = z.object({
  ref: z.string(),
  status: z.string(),
  temple: z.string(),
  darshanType: z.string(),
  date: z.string(),
  start: z.string(),
  end: z.string(),
  pax: z.number().int(),
  admitted: z.number().int(),
  attendees: z.array(z.object({ name: z.string(), ageBand: z.string() })),
  createdAt: z.iso.datetime(),
  cancelledAt: z.iso.datetime().nullable(),
});
export type ExportedBooking = z.infer<typeof ExportedBooking>;

/** Waitlist entry as included in a personal data export (R2). */
export const ExportedWaitlistEntry = z.object({
  status: z.string(),
  temple: z.string(),
  darshanType: z.string(),
  date: z.string(),
  start: z.string(),
  pax: z.number().int(),
  createdAt: z.iso.datetime(),
  offeredAt: z.iso.datetime().nullable(),
  closedAt: z.iso.datetime().nullable(),
});
export type ExportedWaitlistEntry = z.infer<typeof ExportedWaitlistEntry>;

/** Everything Mandir Darshan Seva holds about the signed-in person (DPDP right to access). */
export const AccountExport = z.object({
  exportedAt: z.iso.datetime(),
  profile: z.object({
    id: z.uuid(),
    email: z.string(),
    name: z.string(),
    preferredLocale: SupportedLocale,
    createdAt: z.iso.datetime(),
  }),
  memberships: z.array(MembershipSummary),
  platformRoles: z.array(PlatformRole),
  bookings: z.array(ExportedBooking),
  demoQueue: z.array(DemoQueueRecord),
  waitlist: z.array(ExportedWaitlistEntry),
  /** Family members saved for quick booking. */
  circle: CircleExport.nullable(),
  savedAttendees: z.array(
    z.object({ displayName: z.string(), ageBand: z.string(), savedAt: z.iso.datetime() }),
  ),
  /** Phones that receive booking notifications (R2). Tokens are not shown. */
  notificationDevices: z.array(
    z.object({
      platform: z.enum(["android", "ios"]),
      language: SupportedLocale,
      registeredAt: z.iso.datetime(),
    }),
  ),
  /** WhatsApp numbers linked for booking by chat (ADR-048). */
  whatsappNumbers: z.array(z.object({ number: z.string(), linkedAt: z.iso.datetime() })),
  /** Open "notify me when crowd is low" requests (ADR-054). */
  crowdWatches: z.array(
    z.object({ templeSlug: z.string(), createdAt: z.iso.datetime(), expiresAt: z.iso.datetime() }),
  ),
});
export type AccountExport = z.infer<typeof AccountExport>;

/** Sign-in methods offered (ADR-045). Google appears only when its keys are configured on the server. */
export const SignInOptions = z.object({
  google: z.boolean(),
  /** Where the app opens the phone's browser for Google sign-in (null when Google is off). */
  googleMobileStartUrl: z.string().nullable(),
});
export type SignInOptions = z.infer<typeof SignInOptions>;

/** Query for starting Google sign-in from the app: base64url SHA-256 of the app's secret verifier. */
export const GoogleMobileStartQuery = z.object({ challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

export const GoogleMobileFinishQuery = z.object({
  challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  error: z.string().max(200).optional(),
});

export const GoogleMobileExchange = z.object({
  code: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/),
  verifier: z.string().regex(/^[A-Za-z0-9_-]{43,128}$/),
});
export type GoogleMobileExchange = z.infer<typeof GoogleMobileExchange>;

export const GoogleMobileToken = z.object({ token: z.string() });
export type GoogleMobileToken = z.infer<typeof GoogleMobileToken>;

/** Presentation only. Keep the original address for authentication and account exports. */
export function maskAccountEmail(email: string) {
  if (!email) return "";
  const [name, domain, ...rest] = email.split("@");
  if (!name || !domain || rest.length) return "•••";
  return name[0] + "•••@" + domain[0] + "•••";
}
