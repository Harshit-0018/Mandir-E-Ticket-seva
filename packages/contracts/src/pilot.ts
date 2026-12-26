/** Pilot readiness (ADR-046): temple authorisation records, booking-mode changes and "For temples" join requests. */
import { z } from "zod";
import { BookingMode } from "./domain-enums.js";
import { Email } from "./identity.js";

const IsoDate = z.iso.date();
const Text = (max: number) => z.string().trim().min(1).max(max);

export const AuthorisationScope = z.enum(["BOOKING", "CROWD_DATA", "CONTENT"]);
export type AuthorisationScope = z.infer<typeof AuthorisationScope>;

export const TempleAuthorisation = z.object({
  id: z.uuid(),
  templeId: z.uuid(),
  scope: AuthorisationScope,
  signatoryName: z.string(),
  signatoryRole: z.string(),
  documentRef: z.string(),
  signedOn: IsoDate,
  validUntil: IsoDate.nullable(),
  notes: z.string().nullable(),
  recordedAt: z.iso.datetime(),
  recordedBy: z.string().nullable(),
  /** ACTIVE, EXPIRED (past validUntil) or REVOKED. */
  state: z.enum(["ACTIVE", "EXPIRED", "REVOKED"]),
  revokedAt: z.iso.datetime().nullable(),
  revokeReason: z.string().nullable(),
});
export type TempleAuthorisation = z.infer<typeof TempleAuthorisation>;

export const TempleAuthorisationList = z.object({
  templeId: z.uuid(),
  bookingMode: BookingMode,
  bookingAuthorised: z.boolean(),
  items: z.array(TempleAuthorisation),
});
export type TempleAuthorisationList = z.infer<typeof TempleAuthorisationList>;

export const RecordAuthorisationBody = z
  .object({
    scope: AuthorisationScope,
    signatoryName: Text(160),
    signatoryRole: Text(160),
    /** Where the signed letter is kept (letter number, file name, folder). Never the document itself. */
    documentRef: Text(300),
    signedOn: IsoDate,
    validUntil: IsoDate.nullable().default(null),
    notes: z.string().trim().max(1000).nullable().default(null),
  })
  .strict()
  .refine((b) => !b.validUntil || b.validUntil >= b.signedOn, {
    message: "Must be on or after the signing date",
    path: ["validUntil"],
  });
export type RecordAuthorisationBody = z.infer<typeof RecordAuthorisationBody>;

export const RevokeAuthorisationBody = z.object({ reason: Text(500) }).strict();
export type RevokeAuthorisationBody = z.infer<typeof RevokeAuthorisationBody>;

/** Real temples move between information-only and taking bookings here; demo temples never change. */
export const ChangeBookingModeBody = z.object({ bookingMode: z.enum(["INFO_ONLY", "NATIVE"]) }).strict();
export type ChangeBookingModeBody = z.infer<typeof ChangeBookingModeBody>;

export const JoinInterest = z.enum(["BOOKING", "GATE_SCANNING", "CROWD_DASHBOARD", "TEMPLE_PAGE"]);
export type JoinInterest = z.infer<typeof JoinInterest>;

export const JoinRequestBody = z
  .object({
    templeName: Text(160),
    city: Text(80),
    state: Text(80),
    contactName: Text(120),
    contactRole: Text(120),
    email: Email,
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a phone number")
      .nullable()
      .default(null),
    interests: z.array(JoinInterest).min(1).max(4),
    message: z.string().trim().max(2000).nullable().default(null),
    locale: z.enum(["en", "hi", "ta", "te"]).default("en"),
    /** Must be true: the person agrees to be contacted about joining. */
    consent: z.literal(true),
    /** Honeypot: real people leave it empty. */
    website: z.string().max(0).optional(),
  })
  .strict();
export type JoinRequestBody = z.infer<typeof JoinRequestBody>;

export const JoinRequestStatus = z.enum(["NEW", "CONTACTED", "ONBOARDED", "CLOSED"]);
export type JoinRequestStatus = z.infer<typeof JoinRequestStatus>;

export const PartnershipAction = z.enum(["CALL", "MEETING", "DEMO", "FOLLOW_UP"]);
export type PartnershipAction = z.infer<typeof PartnershipAction>;
export const PartnershipFollowUp = z.object({ action: PartnershipAction, date: IsoDate }).strict();
export const PartnershipActivity = z.object({
  at: z.iso.datetime(),
  status: JoinRequestStatus,
  completed: PartnershipAction.nullable(),
  scheduled: PartnershipFollowUp.nullable(),
});
export const JoinRequest = z.object({
  followUp: PartnershipFollowUp.nullable(),
  activity: z.array(PartnershipActivity),
  id: z.uuid(),
  templeName: z.string(),
  city: z.string(),
  state: z.string(),
  contactName: z.string(),
  contactRole: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  interests: z.array(JoinInterest),
  message: z.string().nullable(),
  locale: z.string(),
  status: JoinRequestStatus,
  staffNote: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type JoinRequest = z.infer<typeof JoinRequest>;

export const JoinRequestList = z.object({ items: z.array(JoinRequest) });
export type JoinRequestList = z.infer<typeof JoinRequestList>;

export const UpdateJoinRequestBody = z
  .object({
    followUp: PartnershipFollowUp.nullable().optional(),
    completed: z.boolean().optional(),
    expectedUpdatedAt: z.iso.datetime().optional(),
    status: JoinRequestStatus,
    staffNote: z.string().trim().max(2000).nullable().default(null),
  })
  .strict();
export type UpdateJoinRequestBody = z.infer<typeof UpdateJoinRequestBody>;

export const JoinRequestAccepted = z.object({ received: z.literal(true) });
