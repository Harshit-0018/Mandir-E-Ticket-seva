import { Inject, Injectable } from "@nestjs/common";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { memberships, platformRoles } from "../../tenancy/infra/schema.js";
import { accounts, rateLimits, sessions, users, verifications } from "../infra/schema.js";

/** The identity module's side of the DPDP rights (ADR-033): profile export and erasure of a person. */
@Injectable()
export class UserLifecycleService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async profile(userId: string) {
    const [u] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!u || u.deletedAt) throw new AppException("NOT_FOUND", 404, "Account not found");
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      preferredLocale: u.preferredLocale,
      createdAt: u.createdAt,
    };
  }

  /**
   * Locks the person's row and refuses deletion while they hold staff access: a temple or the platform
   * must remove that access first, so no workspace silently loses an administrator.
   */
  async lockForDeletion(tx: Tx, userId: string): Promise<{ email: string }> {
    const [u] = await tx
      .select({ email: users.email })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .for("update");
    if (!u) throw new AppException("NOT_FOUND", 404, "Account not found");
    const [staff] = await tx.execute<{ n: number }>(sql`
      select (select count(*) from ${memberships} where user_id = ${userId} and status = 'ACTIVE')
           + (select count(*) from ${platformRoles} where user_id = ${userId}) as n`);
    if (Number(staff?.n ?? 0) > 0) {
      throw new AppException(
        "ACCOUNT_HAS_STAFF_ACCESS",
        409,
        "Staff access must be removed first",
        "This account has temple or platform staff access. Another administrator must remove it before the account can be deleted.",
      );
    }
    return u;
  }

  /** Signs the person out everywhere and replaces everything that identifies them. */
  async anonymise(tx: Tx, userId: string, email: string, now: Date): Promise<void> {
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.delete(accounts).where(eq(accounts.userId, userId));
    // Pending sign-in codes and attempt counters are keyed by email.
    const pattern = `%${email.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    await tx.execute(sql`delete from ${verifications} where identifier like ${pattern}`);
    await tx
      .update(users)
      .set({
        name: "",
        email: `deleted-${userId}@deleted.invalid`,
        emailVerified: false,
        image: null,
        updatedAt: now,
        deletedAt: now,
      })
      .where(eq(users.id, userId));
  }

  /**
   * Retention (privacy notice, ADR-034): removes expired sessions (with their IP address and browser),
   * expired sign-in codes, and sign-in attempt counters older than a day.
   */
  async purgeExpired(now: Date): Promise<{ sessions: number; codes: number; counters: number }> {
    const dayAgo = new Date(now.getTime() - 86_400_000);
    const s = await this.db
      .delete(sessions)
      .where(lt(sessions.expiresAt, now))
      .returning({ id: sessions.id });
    const c = await this.db
      .delete(verifications)
      .where(lt(verifications.expiresAt, now))
      .returning({ id: verifications.id });
    const r = await this.db
      .delete(rateLimits)
      .where(lt(rateLimits.lastRequest, dayAgo.getTime()))
      .returning({ id: rateLimits.id });
    return { sessions: s.length, codes: c.length, counters: r.length };
  }
}
