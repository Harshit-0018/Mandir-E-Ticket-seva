import { DeliveryDeferred } from "../../../infra/delivery-deferred.js";
import { randomUUID } from "node:crypto";
import { reportError } from "../../../infra/monitoring/error-reporting.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";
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
  private wake: (() => void) | undefined;
  onEnqueue(wake: (() => void) | undefined): void {
    this.wake = wake;
  }
  /** Must be called inside the use case's transaction. */
  async enqueue(tx: Tx, e: OutboxEvent): Promise<string> {
    if ("_delivery" in e.payload) throw new Error("Reserved outbox metadata");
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
    // A local hint only. A separate connection cannot see this row until commit.
    this.wake?.();
    return row!.id;
  }
}

@Injectable()
export class OutboxDispatcher {
  private readonly logger = new Logger(OutboxDispatcher.name);
  private readonly handlers = new Map<string, Map<string, OutboxHandler>>();

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  register(eventType: string, handler: OutboxHandler, channel = "primary"): void {
    const group = this.handlers.get(eventType) ?? new Map<string, OutboxHandler>();
    if (group.has(channel)) throw new Error("Duplicate outbox channel for " + eventType);
    group.set(channel, handler);
    this.handlers.set(eventType, group);
  }

  /** One atomic claim. available_at doubles as the lease deadline. Never wait on I/O in a transaction. */
  private async claim() {
    const token = randomUUID();
    const [row] = await this.db
      .update(outbox)
      .set({
        availableAt: sql`now()+interval '2 minutes'`,
        payload: sql`jsonb_set(payload,'{_delivery}',jsonb_build_object('token',${token}::text,'done',coalesce(payload#>'{_delivery,done}','[]'::jsonb)))`,
      })
      .where(
        sql`id=(
      select q.id from outbox q
      where q.dispatched_at is null and q.failed_at is null and q.available_at<=now()
      and not exists (
        select 1 from outbox p where p.dispatched_at is null and p.failed_at is null
        and p.aggregate_type=q.aggregate_type and p.aggregate_id=q.aggregate_id
        and p.id<>q.id and (
          (p.payload#>>'{_delivery,token}' is not null and p.available_at>now())
          or (p.available_at<=now() and (p.created_at,p.id)<(q.created_at,q.id))
        )
      )
      order by case
        when q.event_type in ('operations.emergency_started','operations.emergency_ended') then 0
        when q.available_at < now()-interval '1 minute' then 1
        when q.event_type in ('booking.confirmed','booking.cancelled','waitlist.offered') then 2
        else 3 end, q.available_at, q.id
      limit 1 for update of q skip locked
    )`,
      )
      .returning();
    if (!row) return;
    const owned = and(
      eq(outbox.id, row.id),
      isNull(outbox.dispatchedAt),
      isNull(outbox.failedAt),
      sql`payload#>>'{_delivery,token}'=${token}`,
    );
    return { row, owned };
  }

  private async dispatchOne(claim: Awaited<ReturnType<OutboxDispatcher["claim"]>>): Promise<boolean> {
    if (!claim) return false;
    const { row, owned } = claim;
    const {
      _delivery,
      _redact: _removed,
      ...payload
    } = row.payload as Record<string, unknown> & { _delivery: { done: string[] }; _redact?: string[] };
    const done = new Set(_delivery.done);
    const attempts = row.attempts + 1;
    const handlers = this.handlers.get(row.eventType);
    // Long broadcasts renew their lease. A stale worker cannot acknowledge a replacement claim.
    const timer = setInterval(() => {
      void this.db
        .update(outbox)
        .set({ availableAt: sql`now()+interval '2 minutes'` })
        .where(owned)
        .catch(() => this.logger.warn("Lease renewal failed"));
    }, 30000);
    try {
      const pending = [...(handlers ?? [])].filter(([name]) => !done.has(name));
      const results = await Promise.allSettled(
        pending.map(async ([name, handler]) => {
          await handler({
            id: row.id,
            eventType: row.eventType,
            aggregateId: row.aggregateId,
            templeId: row.templeId,
            payload: structuredClone(payload),
            attempts,
          });
          if (pending.length > 1) {
            await this.db
              .update(outbox)
              .set({
                payload: sql`jsonb_set(payload,'{_delivery,done}',(payload#>'{_delivery,done}') || jsonb_build_array(${name}::text))`,
              })
              .where(owned);
          }
        }),
      );
      const failure = results.find((r) => r.status === "rejected");
      if (failure) {
        const reason: unknown = failure.reason;
        const delay = Math.max(
          backoffMs(attempts),
          reason instanceof DeliveryDeferred ? Math.min(Math.ceil(reason.retryAfterMs), 3600000) : 0,
        );
        const message =
          reason instanceof Error &&
          /^(Brevo refused the email: \d{3}|Expo push responded \d{3}|Website revalidation failed with HTTP \d{3}|Provider cooling down)$/.test(
            reason.message,
          )
            ? reason.message
            : "Delivery failed";
        const [saved] = await this.db
          .update(outbox)
          .set({
            attempts,
            lastError: message,
            payload: sql`payload #- '{_delivery,token}'`,
            availableAt: sql`now()+${delay}::int * interval '1 millisecond'`,
            ...(attempts >= MAX_ATTEMPTS ? { failedAt: sql`now()` } : {}),
          })
          .where(owned)
          .returning({ id: outbox.id });
        if (saved) {
          this.logger.warn(`Outbox event ${row.id} failed attempt ${attempts}: ${message}`);
          if (attempts >= MAX_ATTEMPTS)
            reportError(new Error(message), { job: "outbox", event: row.eventType });
        }
      } else {
        await this.db
          .update(outbox)
          .set({
            dispatchedAt: sql`now()`,
            attempts,
            lastError: null,
            payload: sql`payload - '_delivery' - '_redact' - array(select jsonb_array_elements_text(coalesce(payload->'_redact','[]'::jsonb)))`,
          })
          .where(owned);
      }
      return true;
    } finally {
      clearInterval(timer);
    }
  }

  async runOnce(limit = 50): Promise<number> {
    if (limit <= 0) return 0;
    const first = await this.claim();
    if (!first) return 0;
    let remaining = limit;
    let count = 0;
    const lane = async (_: unknown, index: number) => {
      let initial = index === 0 ? first : undefined;
      while (remaining-- > 0) {
        if (!(await this.dispatchOne(initial ?? (await this.claim())))) break;
        initial = undefined;
        count++;
      }
    };
    const results = await Promise.allSettled(Array.from({ length: Math.min(3, limit) }, lane));
    const error = results.find((r) => r.status === "rejected");
    if (error) throw error.reason;
    return count;
  }
}
