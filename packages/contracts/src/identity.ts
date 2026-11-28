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
