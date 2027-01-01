import { Inject, Injectable, Logger } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { RequestHandler } from "express";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export function reviewEnabled(env: Env) {
  return (
    env.REVIEW_IDLE &&
    env.NODE_ENV === "production" &&
    env.DEPLOYMENT_STAGE === "staging" &&
    env.RUN_OUTBOX_WORKER
  );
}

// Aggregate operations read model. No tenant data leaves the database.
export async function safeToPause(db: Pick<Database, "execute">) {
  const [row] = await db.execute<{ quiet: boolean }>(sql`
 select not (
 exists(select 1 from temple_authorisations where revoked_at is null)
 or exists(select 1 from temples where booking_mode='NATIVE' and status='ACTIVE')
 or exists(select 1 from temple_emergencies where ended_at is null)
 or exists(select 1 from booking_holds where status='ACTIVE')
 or exists(select 1 from waitlist_entries where status in ('WAITING','OFFERED'))
 or exists(select 1 from bookings b join slots s on s.id=b.slot_id where b.status='CONFIRMED'
 and ((s.starts_at<=now()+interval '2 hours' and s.ends_at>=now()-interval '2 hours')
 or (b.reminder_queued_at is null and s.starts_at between now() and now()+interval '26 hours')))
 or exists(select 1 from demo_queue where left_at is null and served_at is null
 and day=to_char(now() at time zone 'Asia/Kolkata','YYYY-MM-DD'))
 or exists(select 1 from crowd_watches where notified_at is null and expires_at>now())
 or exists(select 1 from outbox where dispatched_at is null and failed_at is null)
 ) as quiet`);
  return row?.quiet === true;
}

export class IdleWindow {
  private checkAt = Date.now() + 3 * MINUTE;
  private maintenance = Date.now() + HOUR;
  private activity = 0;
  private sleeping = false;
  private warnAt = Date.now() + 8 * HOUR;
  constructor(
    private readonly safe: () => Promise<boolean>,
    private readonly warn: () => void,
    private readonly transition?: (paused: boolean) => void,
  ) {}
  readonly paused = () => this.sleeping;
  readonly wake = () => {
    this.activity++;
    if (this.sleeping) this.transition?.(false);
    this.sleeping = false;
    this.checkAt = Math.max(this.checkAt, Date.now() + 3 * MINUTE);
  };
  // Only the single outbox loop calls this. Polling this clock while asleep performs no I/O.
  readonly poll = async () => {
    const now = Date.now();
    if (now >= this.maintenance) {
      this.maintenance = now + HOUR;
      this.wake();
      this.checkAt = now + 6 * MINUTE;
    }
    if (this.sleeping) return false;
    if (now >= this.warnAt) {
      this.warn();
      this.warnAt = now + 8 * HOUR;
    }
    if (now < this.checkAt) return true;
    this.checkAt = now + 3 * MINUTE;
    const before = this.activity;
    try {
      if ((await this.safe()) && before === this.activity) {
        this.sleeping = true;
        this.transition?.(true);
        this.warnAt = now + 8 * HOUR;
      }
    } catch {
      this.warn();
    }
    return !this.sleeping;
  };
}

@Injectable()
export class ReviewIdle {
  readonly window?: IdleWindow;
  private open = 0;
  constructor(@Inject(ENV) env: Env, @Inject(DRIZZLE) db: Database) {
    const enabled = reviewEnabled(env);
    Logger.log(enabled ? "Review idle policy enabled" : "Review idle policy disabled", "ReviewIdle");
    if (enabled)
      this.window = new IdleWindow(
        async () => this.open === 0 && (await safeToPause(db)),
        () =>
          Logger.warn("Review workers remain active. Check database usage and connectivity.", "ReviewIdle"),
        (paused) => Logger.log(paused ? "Review polling paused" : "Review polling resumed", "ReviewIdle"),
      );
  }
  readonly traffic: RequestHandler = (req, res, next) => {
    const window = this.window;
    if (window && !req.path.startsWith("/v1/health/")) {
      window.wake();
      this.open++;
      const done = () => {
        res.off("close", done);
        res.off("finish", done);
        this.open--;
        window.wake();
      };
      res.once("close", done);
      res.once("finish", done);
    }
    next();
  };
}
