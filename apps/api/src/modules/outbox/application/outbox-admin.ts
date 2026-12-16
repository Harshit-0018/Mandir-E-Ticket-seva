import { Inject, Injectable } from "@nestjs/common";
import type { OutboxFailure } from "@mds/contracts";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { outbox } from "../infra/schema.js";

/**
 * Errors are shown to platform staff, so anything that could identify a person or unlock something is
 * masked: email addresses, phone numbers and long tokens.
 */
export function sanitiseError(message: string | null): string | null {
  if (!message) return null;
  return message
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    .replace(/\+?\d[\d\s-]{8,}\d/g, "[number]")
    .replace(/[\w-]{32,}/g, "[token]")
    .slice(0, 300);
}

/** Platform view of messages that gave up after every retry, and a way to send them again. */
@Injectable()
export class OutboxAdmin {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async failures(): Promise<OutboxFailure[]> {
    const rows = await this.db.execute<{
      event_type: string;
      count: number;
      last_failed_at: string;
      last_error: string | null;
    }>(sql`
      select event_type,
             count(*)::int as count,
             to_char(max(failed_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as last_failed_at,
             (array_agg(last_error order by failed_at desc))[1] as last_error
        from outbox
       where failed_at is not null
       group by event_type
       order by count(*) desc, event_type`);
    return rows.map((r) => ({
      eventType: r.event_type,
      count: r.count,
      lastFailedAt: r.last_failed_at,
      lastError: sanitiseError(r.last_error),
    }));
  }

  /** Puts failed messages back in the queue with a fresh set of retries. Returns how many. */
  async retry(tx: Tx, eventType?: string): Promise<number> {
    const rows = await tx
      .update(outbox)
      .set({ failedAt: null, attempts: 0, availableAt: sql`now()` })
      .where(and(isNotNull(outbox.failedAt), eventType ? eq(outbox.eventType, eventType) : undefined))
      .returning({ id: outbox.id });
    return rows.length;
  }
}
