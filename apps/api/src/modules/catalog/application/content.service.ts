import { Inject, Injectable } from "@nestjs/common";
import {
  BookingMode,
  type ContentRevision,
  type ContentState,
  type ReviewDecisionBody,
  type ReviewQueue,
  RevisionStatus,
  type TempleContentDocument,
} from "@mds/contracts";
import { aliasedTable, and, asc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import { PG_UNIQUE_VIOLATION, pgErrorCode, type Tx } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { users } from "../../identity/infra/schema.js";
import { OutboxWriter } from "../../outbox/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { pointWkt, projectProfile, validateForPublication } from "../domain/content-rules.js";
import { contentRevisions, templeGates, templeProfiles } from "../infra/schema.js";

export const TEMPLE_PUBLISHED = "catalog.temple_published";
const WORKING = ["DRAFT", "IN_REVIEW", "REJECTED"] as const;

type RevisionRow = typeof contentRevisions.$inferSelect;
const author = aliasedTable(users, "author");
const reviewer = aliasedTable(users, "reviewer");

@Injectable()
export class ContentService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OutboxWriter) private readonly outbox: OutboxWriter,
  ) {}

  // ---------- read ----------

  async getState(templeId: string): Promise<ContentState> {
    const temple = await this.requireTemple(this.db, templeId);
    const rows = await this.db
      .select({ r: contentRevisions, authorEmail: author.email, reviewerEmail: reviewer.email })
      .from(contentRevisions)
      .leftJoin(author, eq(author.id, contentRevisions.authorId))
      .leftJoin(reviewer, eq(reviewer.id, contentRevisions.reviewerId))
      .where(
        and(eq(contentRevisions.templeId, templeId), notInArray(contentRevisions.status, ["SUPERSEDED"])),
      );
    const map = (x: (typeof rows)[number]) => toDto(x.r, x.authorEmail, x.reviewerEmail);
    const working = rows.find((x) => (WORKING as readonly string[]).includes(x.r.status));
    const published = rows.find((x) => x.r.status === "PUBLISHED");
    return {
      templeId,
      templeName: temple.name,
      templeSlug: temple.slug,
      bookingMode: BookingMode.parse(temple.bookingMode),
      working: working ? map(working) : null,
      published: published ? map(published) : null,
    };
  }

  async reviewQueue(): Promise<ReviewQueue> {
    const rows = await this.db
      .select({
        revisionId: contentRevisions.id,
        templeId: temples.id,
        templeName: temples.name,
        templeSlug: temples.slug,
        bookingMode: temples.bookingMode,
        authorEmail: author.email,
        submittedAt: contentRevisions.submittedAt,
        hasPublished: sql<boolean>`exists (select 1 from content_revisions p where p.temple_id = ${temples.id} and p.status = 'PUBLISHED')`,
      })
      .from(contentRevisions)
      .innerJoin(temples, eq(temples.id, contentRevisions.templeId))
      .leftJoin(author, eq(author.id, contentRevisions.authorId))
      .where(eq(contentRevisions.status, "IN_REVIEW"))
      .orderBy(asc(contentRevisions.submittedAt));
    return {
      items: rows.map((r) => ({
        revisionId: r.revisionId,
        templeId: r.templeId,
        templeName: r.templeName,
        templeSlug: r.templeSlug,
        bookingMode: BookingMode.parse(r.bookingMode),
        authorEmail: r.authorEmail,
        submittedAt: r.submittedAt!.toISOString(),
        isFirstPublication: !r.hasPublished,
      })),
    };
  }

  async getForReview(revisionId: string): Promise<ContentState> {
    const [rev] = await this.db.select().from(contentRevisions).where(eq(contentRevisions.id, revisionId));
    if (!rev) throw new AppException("NOT_FOUND", 404, "Revision not found");
    return this.getState(rev.templeId);
  }

  // ---------- editing ----------

  async saveDraft(
    templeId: string,
    actor: Principal,
    document: Record<string, unknown>,
    requestId?: string,
  ): Promise<ContentState> {
    try {
      await this.db.transaction(async (tx) => {
        await this.requireTemple(tx, templeId);
        const [working] = await this.lockWorking(tx, templeId);
        if (working?.status === "IN_REVIEW") {
          throw new AppException(
            "CONFLICT",
            409,
            "Under review",
            "This content is waiting for review. Withdraw it before making changes.",
          );
        }
        let id: string;
        if (working) {
          await tx
            .update(contentRevisions)
            .set({ document, status: "DRAFT", authorId: actor.userId, updatedAt: new Date() })
            .where(eq(contentRevisions.id, working.id));
          id = working.id;
        } else {
          const [created] = await tx
            .insert(contentRevisions)
            .values({ templeId, document, authorId: actor.userId })
            .returning({ id: contentRevisions.id });
          id = created!.id;
        }
        await this.audit.record(tx, {
          actor,
          templeId,
          action: "content.draft_saved",
          entity: "content_revision",
          entityId: id,
          requestId,
        });
      });
    } catch (err) {
      // Two editors creating the first draft at the same time: the partial unique index lets only one win.
      if (pgErrorCode(err) === PG_UNIQUE_VIOLATION) {
        throw new AppException(
          "CONFLICT",
          409,
          "Edited elsewhere",
          "Someone else just started a draft. Reload and try again.",
        );
      }
      throw err;
    }
    return this.getState(templeId);
  }

  async submit(templeId: string, actor: Principal, requestId?: string): Promise<ContentState> {
    await this.db.transaction(async (tx) => {
      const temple = await this.requireTemple(tx, templeId);
      const [working] = await this.lockWorking(tx, templeId);
      if (!working || working.status === "IN_REVIEW") {
        throw new AppException(
          "CONFLICT",
          409,
          "Nothing to submit",
          "Save a draft before submitting it for review.",
        );
      }
      const result = validateForPublication(working.document, BookingMode.parse(temple.bookingMode));
      if (!result.ok) {
        throw new AppException(
          "VALIDATION_FAILED",
          400,
          "Content is incomplete",
          "Fix the highlighted fields before submitting.",
          result.issues,
        );
      }
      await tx
        .update(contentRevisions)
        .set({ status: "IN_REVIEW", document: result.doc, submittedAt: new Date(), updatedAt: new Date() })
        .where(eq(contentRevisions.id, working.id));
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "content.submitted",
        entity: "content_revision",
        entityId: working.id,
        requestId,
      });
    });
    return this.getState(templeId);
  }

  async withdraw(templeId: string, actor: Principal, requestId?: string): Promise<ContentState> {
    await this.db.transaction(async (tx) => {
      const [working] = await this.lockWorking(tx, templeId);
      if (working?.status !== "IN_REVIEW") throw new AppException("CONFLICT", 409, "Not under review");
      await tx
        .update(contentRevisions)
        .set({ status: "DRAFT", submittedAt: null, updatedAt: new Date() })
        .where(eq(contentRevisions.id, working.id));
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "content.withdrawn",
        entity: "content_revision",
        entityId: working.id,
        requestId,
      });
    });
    return this.getState(templeId);
  }

  // ---------- review & publish ----------

  async review(
    revisionId: string,
    actor: Principal,
    body: ReviewDecisionBody,
    requestId?: string,
  ): Promise<ContentState> {
    const templeId = await this.db.transaction(async (tx) => {
      const [rev] = await tx
        .select()
        .from(contentRevisions)
        .where(eq(contentRevisions.id, revisionId))
        .for("update");
      if (!rev) throw new AppException("NOT_FOUND", 404, "Revision not found");
      if (rev.status !== "IN_REVIEW") {
        throw new AppException(
          "CONFLICT",
          409,
          "Not waiting for review",
          "This revision has already been reviewed.",
        );
      }
      // Four-eyes principle; a platform admin may approve their own work (recorded as self-approved).
      const self = rev.authorId === actor.userId;
      if (self && !actor.platformRoles.includes("platform_admin")) {
        throw new AppException(
          "FORBIDDEN",
          403,
          "Cannot review own work",
          "Another reviewer must review this change.",
        );
      }
      const temple = await this.requireTemple(tx, rev.templeId);

      if (body.decision === "reject") {
        await tx
          .update(contentRevisions)
          .set({
            status: "REJECTED",
            reviewerId: actor.userId,
            reviewComment: body.comment ?? null,
            reviewedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(contentRevisions.id, rev.id));
        await this.audit.record(tx, {
          actor,
          templeId: rev.templeId,
          action: "content.rejected",
          entity: "content_revision",
          entityId: rev.id,
          after: { comment: body.comment ?? null },
          requestId,
        });
        return rev.templeId;
      }

      const result = validateForPublication(rev.document, BookingMode.parse(temple.bookingMode));
      if (!result.ok) {
        throw new AppException("VALIDATION_FAILED", 400, "Content is incomplete", undefined, result.issues);
      }
      await this.publish(tx, rev, result.doc, temple, actor, body.comment, self, requestId);
      return rev.templeId;
    });
    return this.getState(templeId);
  }

  /** Projects an approved revision into the public tables. Runs inside the review transaction. */
  private async publish(
    tx: Tx,
    rev: RevisionRow,
    doc: TempleContentDocument,
    temple: typeof temples.$inferSelect,
    actor: Principal,
    comment: string | undefined,
    selfApproved: boolean,
    requestId?: string,
  ): Promise<void> {
    const now = new Date();
    await tx
      .update(contentRevisions)
      .set({ status: "SUPERSEDED", updatedAt: now })
      .where(and(eq(contentRevisions.templeId, rev.templeId), eq(contentRevisions.status, "PUBLISHED")));
    await tx
      .update(contentRevisions)
      .set({
        status: "PUBLISHED",
        document: doc,
        reviewerId: actor.userId,
        reviewComment: comment ?? null,
        reviewedAt: now,
        publishedAt: now,
        updatedAt: now,
      })
      .where(eq(contentRevisions.id, rev.id));

    const p = projectProfile(doc);
    const values = {
      templeId: rev.templeId,
      revisionId: rev.id,
      document: doc,
      location: pointWkt(p.lat, p.lng),
      stateCode: p.stateCode,
      city: p.city,
      district: p.district,
      deities: p.deities,
      tags: p.tags,
      searchText: p.searchText,
      publishedAt: now,
    };
    await tx
      .insert(templeProfiles)
      .values(values)
      .onConflictDoUpdate({ target: templeProfiles.templeId, set: values });

    // Gates keep stable ids by key; removed gates are deactivated, never deleted (check-ins reference them).
    const keys = doc.gates.map((g) => g.key);
    for (const [i, g] of doc.gates.entries()) {
      const gate = {
        templeId: rev.templeId,
        key: g.key,
        name: g.name,
        location: g.lat !== undefined && g.lng !== undefined ? pointWkt(g.lat, g.lng) : null,
        accessible: g.accessible,
        active: true,
        sortOrder: i,
        updatedAt: now,
      };
      await tx
        .insert(templeGates)
        .values(gate)
        .onConflictDoUpdate({ target: [templeGates.templeId, templeGates.key], set: gate });
    }
    await tx
      .update(templeGates)
      .set({ active: false, updatedAt: now })
      .where(
        and(
          eq(templeGates.templeId, rev.templeId),
          keys.length ? notInArray(templeGates.key, keys) : sql`true`,
        ),
      );

    if (temple.status === "DRAFT") {
      await tx.update(temples).set({ status: "ACTIVE", updatedAt: now }).where(eq(temples.id, temple.id));
    }
    await this.audit.record(tx, {
      actor,
      templeId: rev.templeId,
      action: "content.published",
      entity: "content_revision",
      entityId: rev.id,
      after: { selfApproved, firstPublication: temple.status === "DRAFT" },
      requestId,
    });
    await this.outbox.enqueue(tx, {
      eventType: TEMPLE_PUBLISHED,
      aggregateType: "temple",
      aggregateId: rev.templeId,
      templeId: rev.templeId,
      payload: { slug: temple.slug },
      requestId,
    });
  }

  // ---------- helpers ----------

  private async requireTemple(db: Database | Tx, templeId: string) {
    const [t] = await db.select().from(temples).where(eq(temples.id, templeId));
    if (!t) throw new AppException("NOT_FOUND", 404, "Temple not found");
    return t;
  }

  private lockWorking(tx: Tx, templeId: string) {
    return tx
      .select()
      .from(contentRevisions)
      .where(and(eq(contentRevisions.templeId, templeId), inArray(contentRevisions.status, [...WORKING])))
      .for("update");
  }
}

function toDto(r: RevisionRow, authorEmail: string | null, reviewerEmail: string | null): ContentRevision {
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return {
    id: r.id,
    templeId: r.templeId,
    status: RevisionStatus.parse(r.status),
    document: r.document,
    authorEmail,
    reviewerEmail,
    reviewComment: r.reviewComment,
    submittedAt: iso(r.submittedAt),
    reviewedAt: iso(r.reviewedAt),
    publishedAt: iso(r.publishedAt),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
