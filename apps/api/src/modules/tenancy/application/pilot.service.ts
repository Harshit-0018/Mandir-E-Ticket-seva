import { Inject, Injectable } from "@nestjs/common";
import {
  BookingMode,
  type ChangeBookingModeBody,
  type JoinRequest,
  type JoinRequestBody,
  PartnershipActivity,
  PartnershipFollowUp,
  JoinInterest,
  JoinRequestStatus,
  type RecordAuthorisationBody,
  type TempleAuthorisation,
  type TempleAuthorisationList,
  type TempleTenant,
  TempleStatus,
  type UpdateJoinRequestBody,
} from "@mds/contracts";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { PG_CHECK_VIOLATION, pgConstraint, pgErrorCode } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { users } from "../../identity/infra/schema.js";
import { OutboxWriter } from "../../outbox/index.js";
import { templeAuthorisations, templeJoinRequests, temples } from "../infra/schema.js";

export const JOIN_REQUEST_RECEIVED = "tenancy.join_request_received";
/** At most this many requests per email address in 24 hours (the form is public). */
export const JOIN_REQUESTS_PER_EMAIL_PER_DAY = 3;

type AuthRow = typeof templeAuthorisations.$inferSelect;
type JoinRow = typeof templeJoinRequests.$inferSelect;

/** Today's date in India Standard Time (authorisation validity is by calendar date there). */
export function istToday(now: Date): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function authorisationState(row: Pick<AuthRow, "revokedAt" | "validUntil">, today: string) {
  if (row.revokedAt) return "REVOKED" as const;
  if (row.validUntil && row.validUntil < today) return "EXPIRED" as const;
  return "ACTIVE" as const;
}

const notAuthorised = () =>
  new AppException(
    "TEMPLE_NOT_AUTHORISED",
    409,
    "No booking permission recorded",
    "Record the temple's written permission for online booking first (Permissions), then switch booking on.",
  );

/** Pilot readiness (ADR-046): written permissions, switching online booking on/off, and join requests. */
@Injectable()
export class PilotService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OutboxWriter) private readonly outbox: OutboxWriter,
  ) {}

  // ---------- Authorisations ----------

  async listAuthorisations(templeId: string, now = new Date()): Promise<TempleAuthorisationList> {
    const temple = await this.temple(templeId);
    const rows = await this.db
      .select({ a: templeAuthorisations, by: users.email })
      .from(templeAuthorisations)
      .leftJoin(users, eq(users.id, templeAuthorisations.recordedBy))
      .where(eq(templeAuthorisations.templeId, templeId))
      .orderBy(desc(templeAuthorisations.recordedAt));
    const today = istToday(now);
    const items = rows.map(({ a, by }) => this.toDto(a, by, today));
    return {
      templeId,
      bookingMode: BookingMode.parse(temple.bookingMode),
      bookingAuthorised: items.some((i) => i.scope === "BOOKING" && i.state === "ACTIVE"),
      items,
    };
  }

  async recordAuthorisation(
    actor: Principal,
    templeId: string,
    body: RecordAuthorisationBody,
    requestId?: string,
    now = new Date(),
  ): Promise<TempleAuthorisation> {
    const temple = await this.temple(templeId);
    if (temple.bookingMode === "DEMO") {
      throw new AppException(
        "BOOKING_MODE_NOT_SUPPORTED",
        422,
        "Demo temple",
        "Demo temples are fictional; they cannot hold a real temple's permission.",
      );
    }
    if (body.signedOn > istToday(now)) {
      throw new AppException(
        "VALIDATION_FAILED",
        400,
        "Invalid date",
        "The signing date cannot be in the future.",
        [{ path: "signedOn", message: "Cannot be in the future" }],
      );
    }
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(templeAuthorisations)
        .values({ templeId, ...body, recordedBy: actor.userId })
        .returning();
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "temple.authorisation_recorded",
        entity: "temple_authorisation",
        entityId: row!.id,
        after: {
          scope: body.scope,
          signatoryRole: body.signatoryRole,
          signedOn: body.signedOn,
          validUntil: body.validUntil,
          documentRef: body.documentRef,
        },
        requestId,
      });
      return this.toDto(row!, actor.email, istToday(now));
    });
  }

  async revokeAuthorisation(
    actor: Principal,
    templeId: string,
    id: string,
    reason: string,
    requestId?: string,
    now = new Date(),
  ): Promise<TempleAuthorisation> {
    try {
      return await this.db.transaction(async (tx) => {
        const [row] = await tx
          .update(templeAuthorisations)
          .set({ revokedAt: now, revokedBy: actor.userId, revokeReason: reason })
          .where(
            and(
              eq(templeAuthorisations.id, id),
              eq(templeAuthorisations.templeId, templeId),
              sql`${templeAuthorisations.revokedAt} is null`,
            ),
          )
          .returning();
        if (!row) {
          throw new AppException(
            "NOT_FOUND",
            404,
            "Permission not found",
            "No active permission with this id for this temple.",
          );
        }
        await this.audit.record(tx, {
          actor,
          templeId,
          action: "temple.authorisation_revoked",
          entity: "temple_authorisation",
          entityId: id,
          after: { scope: row.scope, reason },
          requestId,
        });
        return this.toDto(row, null, istToday(now));
      });
    } catch (err) {
      if (pgConstraint(err) === "temples_native_requires_authorisation") {
        throw new AppException(
          "CONFLICT",
          409,
          "Online booking is on",
          "This is the temple's last booking permission. Switch online booking off before revoking it.",
        );
      }
      throw err;
    }
  }

  /**
   * Switch a real temple between information-only and taking bookings here. NATIVE needs an active BOOKING
   * authorisation (also enforced by the database). Switching off keeps existing bookings valid; new holds stop.
   */
  async changeBookingMode(
    actor: Principal,
    templeId: string,
    body: ChangeBookingModeBody,
    requestId?: string,
  ): Promise<TempleTenant> {
    const before = await this.temple(templeId);
    if (before.bookingMode === "DEMO" || before.bookingMode === "EXTERNAL_OFFICIAL") {
      throw new AppException(
        "BOOKING_MODE_NOT_SUPPORTED",
        422,
        "Mode cannot be changed here",
        before.bookingMode === "DEMO"
          ? "Demo temples stay demo temples."
          : "Temples that book on their own official website keep linking there. Remove the official booking link through a content change first.",
      );
    }
    if (before.bookingMode === body.bookingMode) return this.tenant(before);
    try {
      return await this.db.transaction(async (tx) => {
        const [row] = await tx
          .update(temples)
          .set({ bookingMode: body.bookingMode, updatedAt: new Date() })
          .where(eq(temples.id, templeId))
          .returning();
        await this.audit.record(tx, {
          actor,
          templeId,
          action: "temple.booking_mode_changed",
          entity: "temple",
          entityId: templeId,
          before: { bookingMode: before.bookingMode },
          after: { bookingMode: body.bookingMode },
          requestId,
        });
        return this.tenant(row!);
      });
    } catch (err) {
      if (
        pgErrorCode(err) === PG_CHECK_VIOLATION &&
        pgConstraint(err) === "temples_native_requires_authorisation"
      )
        throw notAuthorised();
      throw err;
    }
  }

  // ---------- Join requests ----------

  async submitJoinRequest(body: JoinRequestBody, now = new Date()): Promise<void> {
    if (body.website) return; // honeypot filled: accept silently, store nothing
    const email = body.email.toLowerCase();
    const recent = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(templeJoinRequests)
      .where(
        and(
          eq(templeJoinRequests.email, email),
          gt(templeJoinRequests.createdAt, new Date(now.getTime() - 24 * 3600_000)),
        ),
      );
    if ((recent[0]?.n ?? 0) >= JOIN_REQUESTS_PER_EMAIL_PER_DAY) {
      throw new AppException(
        "RATE_LIMITED",
        429,
        "Already received",
        "We already have your request and will reply by email. Please wait before sending another.",
      );
    }
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(templeJoinRequests)
        .values({
          templeName: body.templeName,
          city: body.city,
          state: body.state,
          contactName: body.contactName,
          contactRole: body.contactRole,
          email,
          phone: body.phone,
          interests: body.interests,
          message: body.message,
          locale: body.locale,
        })
        .returning({ id: templeJoinRequests.id });
      await this.audit.record(tx, {
        actor: null,
        action: "temple.join_requested",
        entity: "temple_join_request",
        entityId: row!.id,
        after: { templeName: body.templeName, city: body.city, state: body.state },
      });
      // Platform staff are told by email; their addresses are looked up when it is sent, none stored here.
      await this.outbox.enqueue(tx, {
        eventType: JOIN_REQUEST_RECEIVED,
        aggregateType: "temple_join_request",
        aggregateId: row!.id,
        payload: { id: row!.id, templeName: body.templeName, city: body.city, state: body.state },
      });
    });
  }

  async listJoinRequests(status?: JoinRequestStatus, offset = 0): Promise<JoinRequest[]> {
    const rows = await this.db
      .select()
      .from(templeJoinRequests)
      .where(status ? eq(templeJoinRequests.status, status) : undefined)
      .orderBy(desc(templeJoinRequests.createdAt), desc(templeJoinRequests.id))
      .offset(offset)
      .limit(500);
    return rows.map(joinDto);
  }

  async updateJoinRequest(
    actor: Principal,
    id: string,
    body: UpdateJoinRequestBody,
    requestId?: string,
  ): Promise<JoinRequest> {
    return this.db.transaction(async (tx) => {
      const [prior] = await tx
        .select()
        .from(templeJoinRequests)
        .where(eq(templeJoinRequests.id, id))
        .for("update");
      if (!prior) throw new AppException("NOT_FOUND", 404, "Request not found");
      const previous = joinDto(prior);
      if (body.expectedUpdatedAt && body.expectedUpdatedAt !== previous.updatedAt)
        throw new AppException("CONFLICT", 409, "This request changed. Refresh before saving.");
      if (body.completed && !previous.followUp)
        throw new AppException("CONFLICT", 409, "No scheduled follow-up");
      const finished = body.status === "ONBOARDED" || body.status === "CLOSED";
      if (finished && body.followUp)
        throw new AppException("CONFLICT", 409, "Finished requests cannot have a follow-up");
      const scheduled = finished
        ? null
        : body.followUp === undefined
          ? body.completed
            ? null
            : previous.followUp
          : body.followUp;
      const completed = body.completed ? previous.followUp!.action : null;
      const now = new Date(Math.max(Date.now(), prior.updatedAt.getTime() + 1));
      const event = { at: now.toISOString(), status: body.status, completed, scheduled };
      const [row] = await tx
        .update(templeJoinRequests)
        .set({
          status: body.status,
          staffNote: body.staffNote,
          nextAction: scheduled?.action ?? null,
          followUpOn: scheduled?.date ?? null,
          activity: [event, ...previous.activity].slice(0, 25),
          updatedAt: now,
          updatedBy: actor.userId,
        })
        .where(eq(templeJoinRequests.id, id))
        .returning();
      if (!row)
        throw new AppException("NOT_FOUND", 404, "Request not found", "No join request with this id.");
      await this.audit.record(tx, {
        actor,
        action: "temple.join_request_updated",
        entity: "temple_join_request",
        entityId: id,
        after: { status: body.status, completed, scheduled },
        requestId,
      });
      return joinDto(row);
    });
  }

  // ---------- helpers ----------

  private async temple(id: string) {
    const [t] = await this.db.select().from(temples).where(eq(temples.id, id));
    if (!t) throw new AppException("NOT_FOUND", 404, "Temple not found", "No temple with this id.");
    return t;
  }

  private tenant(t: typeof temples.$inferSelect): TempleTenant {
    return {
      id: t.id,
      slug: t.slug,
      name: t.name,
      bookingMode: BookingMode.parse(t.bookingMode),
      status: TempleStatus.parse(t.status),
      directoryVisible: t.directoryVisible,
      createdAt: t.createdAt.toISOString(),
    };
  }

  private toDto(a: AuthRow, recordedBy: string | null, today: string): TempleAuthorisation {
    return {
      id: a.id,
      templeId: a.templeId,
      scope: a.scope as TempleAuthorisation["scope"],
      signatoryName: a.signatoryName,
      signatoryRole: a.signatoryRole,
      documentRef: a.documentRef,
      signedOn: a.signedOn,
      validUntil: a.validUntil,
      notes: a.notes,
      recordedAt: a.recordedAt.toISOString(),
      recordedBy,
      state: authorisationState(a, today),
      revokedAt: a.revokedAt?.toISOString() ?? null,
      revokeReason: a.revokeReason,
    };
  }
}

function joinDto(r: JoinRow): JoinRequest {
  return {
    id: r.id,
    templeName: r.templeName,
    city: r.city,
    state: r.state,
    contactName: r.contactName,
    contactRole: r.contactRole,
    email: r.email,
    phone: r.phone,
    interests: r.interests.map((i) => JoinInterest.parse(i)),
    message: r.message,
    locale: r.locale,
    status: JoinRequestStatus.parse(r.status),
    staffNote: r.staffNote,
    followUp: r.nextAction ? PartnershipFollowUp.parse({ action: r.nextAction, date: r.followUpOn }) : null,
    activity: PartnershipActivity.array().parse(r.activity),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
