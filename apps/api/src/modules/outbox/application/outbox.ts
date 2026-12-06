import { reportError } from "../../../infra/monitoring/error-reporting.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { and, eq, isNull, lte, sql } from "drizzle-orm";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { outbox } from "../infra/schema.js";

export interface OutboxEvent {
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  templeId?: string | null;
  payload: Record<string, unknown>;
  /** Payload keys removed once the event has been delivered (e.g. one-time tokens). */
  redactAfterDispatch?: string[];
  requestId?: string | undefined;
}

export interface DeliveredEvent {
  id: string;
  eventType: string;
  aggregateId: string;
  templeId: string | null;
  payload: Record<string, unknown>;
  attempts: number;
}

export type OutboxHandler = (event: DeliveredEvent) => Promise<void>;

export const MAX_ATTEMPTS = 10;

/** Exponential backoff: 5s, 10s, 20s … capped at 1 hour. */
export function backoffMs(attempts: number): number {
  return Math.min(5_000 * 2 ** Math.max(0, attempts - 1), 3_600_000);
}

@Injectable()
export class OutboxWriter {
  /** Must be called inside the use case's transaction. */
  async enqueue(tx: Tx, e: OutboxEvent): Promise<string> {
    const payload = e.redactAfterDispatch?.length
      ? { ...e.payload, _redact: e.redactAfterDispatch }
      : e.payload;
    const [row] = await tx
      .insert(outbox)
      .values({
        eventType: e.eventType,
        aggregateType: e.aggregateType,
        aggregateId: e.aggregateId,
        templeId: e.templeId ?? null,
        payload,
        requestId: e.requestId ?? null,
      })
      .returning({ id: outbox.id });
    return row!.id;
  }
}

@Injectable()
export class OutboxDispatcher {
  private readonly logger = new Logger(OutboxDispatcher.name);
  private readonly handlers = new Map<string, OutboxHandler[]>();

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  register(eventType: string, handler: OutboxHandler): void {
    this.handlers.set(eventType, [...(this.handlers.get(eventType) ?? []), handler]);
  }

  /**
   * Delivers up to `limit` due events. Rows are locked with SKIP LOCKED, so several workers can run
   * concurrently without delivering the same event twice. Returns the number of events processed.
   */
  async runOnce(limit = 50): Promise<number> {
    return this.db.transaction(async (tx) => {
      const due = await tx
        .select()
        .from(outbox)
        .where(and(isNull(outbox.dispatchedAt), isNull(outbox.failedAt), lte(outbox.availableAt, sql`now()`)))
        .orderBy(outbox.availableAt)
        .limit(limit)
        .for("update", { skipLocked: true });

      for (const row of due) {
        const { _redact, ...payload } = row.payload as Record<string, unknown> & { _redact?: string[] };
        const handlers = this.handlers.get(row.eventType) ?? [];
        try {
          for (const h of handlers) {
            await h({
              id: row.id,
              eventType: row.eventType,
              aggregateId: row.aggregateId,
              templeId: row.templeId,
              payload,
              attempts: row.attempts + 1,
            });
          }
          const kept = Object.fromEntries(
            Object.entries(payload).filter(([k]) => !(_redact ?? []).includes(k)),
          );
          await tx
            .update(outbox)
            .set({ dispatchedAt: sql`now()`, attempts: row.attempts + 1, payload: kept, lastError: null })
            .where(eq(outbox.id, row.id));
        } catch (err) {
          const attempts = row.attempts + 1;
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `Outbox event ${row.id} (${row.eventType}) failed attempt ${attempts}: ${message}`,
          );
          await tx
            .update(outbox)
            .set({
              attempts,
              lastError: message.slice(0, 1000),
              availableAt: new Date(Date.now() + backoffMs(attempts)),
              ...(attempts >= MAX_ATTEMPTS ? { failedAt: new Date() } : {}),
            })
            .where(eq(outbox.id, row.id));
          if (attempts >= MAX_ATTEMPTS) reportError(err, { job: "outbox", event: row.eventType });
        }
      }
      return due.length;
    });
  }
}
