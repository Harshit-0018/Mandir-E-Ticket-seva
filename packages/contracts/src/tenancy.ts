import { z } from "zod";
import { BookingMode, TempleRole } from "./domain-enums.js";
import { Email } from "./identity.js";

export const TempleStatus = z.enum(["DRAFT", "ACTIVE", "SUSPENDED"]);
export type TempleStatus = z.infer<typeof TempleStatus>;

export const MembershipStatus = z.enum(["ACTIVE", "SUSPENDED"]);
export type MembershipStatus = z.infer<typeof MembershipStatus>;

export const Slug = z
  .string()
  .trim()
  .min(3)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens");

export const DirectoryVisibilityBody = z.object({ directoryVisible: z.boolean() }).strict();
export type DirectoryVisibilityBody = z.infer<typeof DirectoryVisibilityBody>;
export const TempleTenant = z.object({
  directoryVisible: z.boolean(),
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  bookingMode: BookingMode,
  status: TempleStatus,
  createdAt: z.iso.datetime(),
});
export type TempleTenant = z.infer<typeof TempleTenant>;

export const CreateTempleBody = z
  .object({
    slug: Slug,
    name: z.string().trim().min(2).max(160),
    bookingMode: BookingMode,
    /** Optional first temple admin; receives an email invitation. */
    adminEmail: Email.optional(),
  })
  .strict();
export type CreateTempleBody = z.infer<typeof CreateTempleBody>;

export const TempleList = z.object({ items: z.array(TempleTenant) });

export const Member = z.object({
  membershipId: z.uuid(),
  userId: z.uuid(),
  email: z.string(),
  name: z.string(),
  role: TempleRole,
  status: MembershipStatus,
  createdAt: z.iso.datetime(),
});
export type Member = z.infer<typeof Member>;

export const PendingInvitation = z.object({
  invitationId: z.uuid(),
  email: z.string(),
  role: TempleRole,
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});
export type PendingInvitation = z.infer<typeof PendingInvitation>;

export const MemberList = z.object({ members: z.array(Member), invitations: z.array(PendingInvitation) });
export type MemberList = z.infer<typeof MemberList>;

export const InviteMemberBody = z.object({ email: Email, role: TempleRole }).strict();
export type InviteMemberBody = z.infer<typeof InviteMemberBody>;

export const UpdateMembershipBody = z
  .object({ role: TempleRole.optional(), status: MembershipStatus.optional() })
  .strict()
  .refine((b) => b.role !== undefined || b.status !== undefined, { message: "Provide role or status" });
export type UpdateMembershipBody = z.infer<typeof UpdateMembershipBody>;

export const AcceptInvitationBody = z.object({ token: z.string().min(20).max(200) }).strict();
export type AcceptInvitationBody = z.infer<typeof AcceptInvitationBody>;

export const AcceptInvitationResponse = z.object({ templeId: z.uuid(), role: TempleRole });
