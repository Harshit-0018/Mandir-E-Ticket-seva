import { z } from "zod";
import { CrowdAlert, PublicCrowdAlert } from "./crowd-v2.js";
import { CurrentCrowd } from "./crowd.js";

/** Temple operations (M6): booking pauses, announcements and the day's dashboard. */

export const BookingPause = z.object({
  id: z.uuid(),
  /** Null pauses every darshan type of the temple. */
  darshanTypeId: z.uuid().nullable(),
  darshanTypeName: z.string().nullable(),
  startsAt: z.iso.datetime({ offset: true }),
  /** Null = until lifted. */
  endsAt: z.iso.datetime({ offset: true }).nullable(),
  reason: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  liftedAt: z.iso.datetime({ offset: true }).nullable(),
});
export type BookingPause = z.infer<typeof BookingPause>;

export const BookingPauseList = z.object({ items: z.array(BookingPause) });
export type BookingPauseList = z.infer<typeof BookingPauseList>;

export const CreatePauseBody = z
  .object({
    darshanTypeId: z.uuid().nullable().default(null),
    /** Defaults to now. */
    startsAt: z.iso.datetime({ offset: true }).optional(),
    endsAt: z.iso.datetime({ offset: true }).nullable().default(null),
    /** Shown to devotees. */
    reason: z.string().trim().min(3).max(200),
  })
  .strict()
  .refine((b) => !b.endsAt || !b.startsAt || new Date(b.endsAt) > new Date(b.startsAt), {
    message: "End must be after start",
    path: ["endsAt"],
  });
export type CreatePauseBody = z.infer<typeof CreatePauseBody>;

/** What devotees see about an active pause. */
export const PublicPause = z.object({
  reason: z.string(),
  until: z.iso.datetime({ offset: true }).nullable(),
});
export type PublicPause = z.infer<typeof PublicPause>;

export const AnnouncementSeverity = z.enum(["INFO", "ADVISORY", "URGENT"]);
export type AnnouncementSeverity = z.infer<typeof AnnouncementSeverity>;

export const AnnouncementStatus = z.enum(["DRAFT", "PUBLISHED", "WITHDRAWN"]);
export type AnnouncementStatus = z.infer<typeof AnnouncementStatus>;

export const AnnouncementInput = z
  .object({
    title: z.string().trim().min(3).max(120),
    body: z.string().trim().min(3).max(1000),
    severity: AnnouncementSeverity.default("INFO"),
    startsAt: z.iso.datetime({ offset: true }).optional(),
    endsAt: z.iso.datetime({ offset: true }).nullable().default(null),
    publish: z.boolean().default(false),
  })
  .strict()
  .refine((b) => !b.endsAt || !b.startsAt || new Date(b.endsAt) > new Date(b.startsAt), {
    message: "End must be after start",
    path: ["endsAt"],
  });
export type AnnouncementInput = z.infer<typeof AnnouncementInput>;

export const Announcement = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string(),
  severity: AnnouncementSeverity,
  status: AnnouncementStatus,
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }).nullable(),
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Announcement = z.infer<typeof Announcement>;

export const AnnouncementList = z.object({ items: z.array(Announcement) });
export type AnnouncementList = z.infer<typeof AnnouncementList>;

export const PublicAnnouncement = Announcement.pick({
  id: true,
  title: true,
  body: true,
  severity: true,
  startsAt: true,
  endsAt: true,
});
export type PublicAnnouncement = z.infer<typeof PublicAnnouncement>;

/** Public operational status of a temple: announcements in effect and booking pauses. */
export const TempleStatusNow = z.object({
  announcements: z.array(PublicAnnouncement),
  /** Pause covering every darshan type, if any. */
  pause: PublicPause.nullable(),
  /** Pauses of single darshan types, keyed by darshan type id. */
  typePauses: z.record(z.string(), PublicPause),
  /** Crowd alerts in effect (R3), most serious first. */
  alerts: z.array(PublicCrowdAlert),
});
export type TempleStatusNow = z.infer<typeof TempleStatusNow>;

export const OpsDashboard = z.object({
  date: z.iso.date(),
  bookings: z.object({
    confirmed: z.number().int(),
    people: z.number().int(),
    admitted: z.number().int(),
    noShow: z.number().int(),
    cancelled: z.number().int(),
  }),
  /** People admitted at the gates in the last 60 minutes. */
  admittedLastHour: z.number().int(),
  crowd: CurrentCrowd,
  pauses: z.array(BookingPause),
  announcements: z.array(Announcement),
  /** Crowd alerts in effect (R3), most serious first. */
  alerts: z.array(CrowdAlert),
});
export type OpsDashboard = z.infer<typeof OpsDashboard>;

/** Server-sent events on `/catalog/temples/{slug}/live` (ADR-010). Data is the full current state. */
export const LiveEventType = z.enum(["crowd", "status"]);
export type LiveEventType = z.infer<typeof LiveEventType>;
