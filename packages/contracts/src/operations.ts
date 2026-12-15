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
/**
 * Emergency mode (ADR-049): one switch that stops new bookings at the whole temple, shows a prominent notice
 * on the website and app, and tells everyone booked for today by app notification, email and WhatsApp.
 */
export const StartEmergencyBody = z.object({ message: z.string().trim().min(5).max(500) }).strict();
export type StartEmergencyBody = z.infer<typeof StartEmergencyBody>;

export const EndEmergencyBody = z.object({ message: z.string().trim().max(500).optional() }).strict();
export type EndEmergencyBody = z.infer<typeof EndEmergencyBody>;

export const TempleEmergency = z.object({
  id: z.uuid(),
  message: z.string(),
  startedAt: z.iso.datetime(),
  startedBy: z.string(),
  endedAt: z.iso.datetime().nullable(),
  endedBy: z.string().nullable(),
  endMessage: z.string().nullable(),
  /** Devotees reached about the start, per channel (filled in as messages go out). */
  notified: z.object({ push: z.number().int(), email: z.number().int(), whatsapp: z.number().int() }),
});
export type TempleEmergency = z.infer<typeof TempleEmergency>;

export const TempleEmergencyList = z.object({
  current: TempleEmergency.nullable(),
  recent: z.array(TempleEmergency),
});
export type TempleEmergencyList = z.infer<typeof TempleEmergencyList>;

export const PublicEmergency = z.object({ message: z.string(), startedAt: z.iso.datetime() });
export type PublicEmergency = z.infer<typeof PublicEmergency>;

/** Gate to office (ADR-052): what staff at a gate can flag for the office team. */
export const StaffAlertKind = z.enum([
  "CROWD_SURGE",
  "MEDICAL",
  "SECURITY",
  "LOST_PERSON",
  "SCANNER_PROBLEM",
  "OTHER",
]);
export type StaffAlertKind = z.infer<typeof StaffAlertKind>;

export const RaiseStaffAlertBody = z
  .object({
    kind: StaffAlertKind,
    gateId: z.uuid().nullable().optional(),
    note: z.string().trim().max(300).optional(),
  })
  .strict();
export type RaiseStaffAlertBody = z.infer<typeof RaiseStaffAlertBody>;

export const StaffAlert = z.object({
  id: z.uuid(),
  kind: StaffAlertKind,
  gateName: z.string().nullable(),
  note: z.string().nullable(),
  raisedAt: z.iso.datetime(),
  raisedBy: z.string(),
  resolvedAt: z.iso.datetime().nullable(),
  resolvedBy: z.string().nullable(),
});
export type StaffAlert = z.infer<typeof StaffAlert>;

export const StaffAlertList = z.object({
  /** Not yet resolved, newest first (only the last 12 hours). */
  active: z.array(StaffAlert),
  /** Resolved in the last 12 hours, newest first. */
  recent: z.array(StaffAlert),
});
export type StaffAlertList = z.infer<typeof StaffAlertList>;

export const TEMPLE_EMERGENCY_STARTED = "operations.emergency_started";
export const TEMPLE_EMERGENCY_ENDED = "operations.emergency_ended";
export const TempleEmergencyPayload = z.object({
  emergencyId: z.uuid(),
  templeId: z.uuid(),
  templeSlug: z.string(),
  templeName: z.string(),
  message: z.string(),
  /** Today at the temple (IST), YYYY-MM-DD: whose devotees are told. */
  localDate: z.iso.date(),
  demo: z.boolean(),
});
export type TempleEmergencyPayload = z.infer<typeof TempleEmergencyPayload>;

export const TempleStatusNow = z.object({
  /** Emergency mode in effect (ADR-049), shown above everything else. */
  emergency: PublicEmergency.nullable(),
  announcements: z.array(PublicAnnouncement),
  /** Pause covering every darshan type, if any. */
  pause: PublicPause.nullable(),
  /** Pauses of single darshan types, keyed by darshan type id. */
  typePauses: z.record(z.string(), PublicPause),
  /** Crowd alerts in effect (R3), most serious first. */
  alerts: z.array(PublicCrowdAlert),
});
export type TempleStatusNow = z.infer<typeof TempleStatusNow>;

/** One darshan session (slot) today, for the operations control room. */
export const DashboardSession = z.object({
  slotId: z.uuid(),
  darshanTypeName: z.string(),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  localStart: z.string(),
  localEnd: z.string(),
  status: z.enum(["OPEN", "CLOSED"]),
  capacity: z.number().int(),
  /** People on confirmed (or no-show) bookings for this session. */
  people: z.number().int(),
  /** People admitted at the gates for this session so far. */
  admitted: z.number().int(),
});
export type DashboardSession = z.infer<typeof DashboardSession>;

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
  /** People admitted at the gates in the last 15 minutes. */
  admittedLast15m: z.number().int(),
  /** Unresolved alerts raised by gate staff for the office. */
  staffAlerts: z.array(StaffAlert),
  /** Today's darshan sessions in start order. */
  sessions: z.array(DashboardSession),
  crowd: CurrentCrowd,
  pauses: z.array(BookingPause),
  announcements: z.array(Announcement),
  /** Crowd alerts in effect (R3), most serious first. */
  alerts: z.array(CrowdAlert),
  /** Emergency mode in effect (ADR-049). */
  emergency: TempleEmergency.nullable(),
});
export type OpsDashboard = z.infer<typeof OpsDashboard>;

/** Server-sent events on `/catalog/temples/{slug}/live` (ADR-010). Data is the full current state. */
export const LiveEventType = z.enum(["crowd", "status"]);
export type LiveEventType = z.infer<typeof LiveEventType>;
