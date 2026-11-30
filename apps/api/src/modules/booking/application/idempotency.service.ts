import { Inject, Injectable } from "@nestjs/common";
import { and, eq, lt, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { requestHash } from "../domain/policy.js";
import { idempotencyKeys } from "../infra/schema.js";

export interface IdempotentResult<T> {
  status: number;
  body: T;
  replayed: boolean;
}

/**
 * Runs an unsafe request at most once per (user, route, key) — LLD §3.4.
 * The work and the stored response commit in one transaction. Concurrent requests with the same
 * key are serialised by a transaction-scoped advisory lock; the second one replays the first's
 * response. Failed requests are not stored, so the client may retry them with the same key.
 */
@Injectable()
export class IdempotencyService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async run<T>(
    userId: string,
    route: string,
    key: string,
    body: unknown,
    status: number,
    work: (tx: Tx) => Promise<T>,
  ): Promise<IdempotentResult<T>> {
    const hash = requestHash(body);
    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`${userId}|${route}|${key}`}, 0))`,
      );
      const [prior] = await tx
        .select()
        .from(idempotencyKeys)
        .where(
          and(
            eq(idempotencyKeys.userId, userId),
            eq(idempotencyKeys.route, route),
            eq(idempotencyKeys.key, key),
          ),
        );
      if (prior) {
        if (prior.requestHash !== hash) {
          throw new AppException(
            "IDEMPOTENCY_KEY_REUSED",
            422,
            "Idempotency key reused",
            "This Idempotency-Key was already used for a different request. Generate a new key.",
          );
        }
        return { status: prior.responseStatus, body: prior.responseBody as T, replayed: true };
      }
      const result = await work(tx);
      await tx.insert(idempotencyKeys).values({
        userId,
        route,
        key,
        requestHash: hash,
        responseStatus: status,
        responseBody: result as object,
      });
      return { status, body: result, replayed: false };
    });
  }

  /** Keys are kept for 24 hours. */
  async purge(now: Date): Promise<number> {
    const rows = await this.db
      .delete(idempotencyKeys)
      .where(lt(idempotencyKeys.createdAt, new Date(now.getTime() - 24 * 3_600_000)))
      .returning({ id: idempotencyKeys.id });
    return rows.length;
  }
}
