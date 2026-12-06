import { Inject, Injectable } from "@nestjs/common";
import {
  type Attendee,
  MAX_SAVED_ATTENDEES,
  type SavedAttendee,
  type SavedAttendeeList,
} from "@mds/contracts";
import { and, asc, eq, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { savedAttendees } from "../infra/schema.js";

type Row = typeof savedAttendees.$inferSelect;
type Actor = Pick<Principal, "userId" | "email">;

/**
 * Family members saved on the account (name and age band only), so a booking is filled in with one tap.
 * Audit events record the change, never the names. Exported with the account and deleted with it.
 */
@Injectable()
export class SavedAttendeesService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(userId: string): Promise<SavedAttendeeList> {
    const rows = await this.db
      .select()
      .from(savedAttendees)
      .where(eq(savedAttendees.userId, userId))
      .orderBy(asc(savedAttendees.createdAt), asc(savedAttendees.displayName));
    return { items: rows.map(dto), max: MAX_SAVED_ATTENDEES };
  }

  async create(p: Actor, body: Attendee): Promise<SavedAttendee> {
    return this.db.transaction(async (tx) => {
      // Serialise one person's saves so the limit holds under double-clicks.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`saved-attendees:${p.userId}`}))`);
      const [{ n }] = (await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(savedAttendees)
        .where(eq(savedAttendees.userId, p.userId))) as [{ n: number }];
      if (n >= MAX_SAVED_ATTENDEES) {
        throw new AppException(
          "CONFLICT",
          409,
          "Saved people limit reached",
          `You can save up to ${MAX_SAVED_ATTENDEES} people. Remove someone first.`,
        );
      }
      await this.assertNameFree(tx, p.userId, body.displayName);
      const now = this.clock.now();
      const [row] = await tx
        .insert(savedAttendees)
        .values({
          userId: p.userId,
          displayName: body.displayName,
          ageBand: body.ageBand,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      await this.audit.record(tx, {
        actor: p,
        action: "user.attendee_saved",
        entity: "saved_attendee",
        entityId: row!.id,
        after: { ageBand: body.ageBand },
      });
      return dto(row!);
    });
  }

  async update(p: Actor, id: string, body: Attendee): Promise<SavedAttendee> {
    return this.db.transaction(async (tx) => {
      await this.assertNameFree(tx, p.userId, body.displayName, id);
      const [row] = await tx
        .update(savedAttendees)
        .set({ displayName: body.displayName, ageBand: body.ageBand, updatedAt: this.clock.now() })
        .where(and(eq(savedAttendees.id, id), eq(savedAttendees.userId, p.userId)))
        .returning();
      if (!row) throw notFound();
      await this.audit.record(tx, {
        actor: p,
        action: "user.attendee_updated",
        entity: "saved_attendee",
        entityId: id,
        after: { ageBand: body.ageBand },
      });
      return dto(row);
    });
  }

  async remove(p: Actor, id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .delete(savedAttendees)
        .where(and(eq(savedAttendees.id, id), eq(savedAttendees.userId, p.userId)))
        .returning({ id: savedAttendees.id });
      if (!row) throw notFound();
      await this.audit.record(tx, {
        actor: p,
        action: "user.attendee_removed",
        entity: "saved_attendee",
        entityId: id,
      });
    });
  }

  async exportForUser(userId: string) {
    const rows = await this.db
      .select()
      .from(savedAttendees)
      .where(eq(savedAttendees.userId, userId))
      .orderBy(asc(savedAttendees.createdAt));
    return rows.map((r) => ({
      displayName: r.displayName,
      ageBand: r.ageBand,
      savedAt: r.createdAt.toISOString(),
    }));
  }

  /** Account deletion: names are erased with the account. */
  async removeAllForUser(tx: Tx, userId: string): Promise<number> {
    const rows = await tx
      .delete(savedAttendees)
      .where(eq(savedAttendees.userId, userId))
      .returning({ id: savedAttendees.id });
    return rows.length;
  }

  private async assertNameFree(tx: Tx, userId: string, name: string, exceptId?: string): Promise<void> {
    const [dup] = await tx
      .select({ id: savedAttendees.id })
      .from(savedAttendees)
      .where(
        and(
          eq(savedAttendees.userId, userId),
          sql`lower(${savedAttendees.displayName}) = lower(${name})`,
          exceptId ? sql`${savedAttendees.id} <> ${exceptId}` : undefined,
        ),
      );
    if (dup) {
      throw new AppException("CONFLICT", 409, "Already saved", "Someone with this name is already saved.");
    }
  }
}

function notFound(): AppException {
  return new AppException("NOT_FOUND", 404, "Saved person not found");
}

function dto(r: Row): SavedAttendee {
  return {
    id: r.id,
    displayName: r.displayName,
    ageBand: r.ageBand as SavedAttendee["ageBand"],
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
