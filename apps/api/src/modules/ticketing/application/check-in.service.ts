import { Inject, Injectable } from "@nestjs/common";
import type { AdmitBody, OfflinePack, ScanOutcome, ScanResult, VerifyScanBody } from "@mds/contracts";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { AuditService } from "../../audit/index.js";
import { type AdmissionView, BookingService } from "../../booking/index.js";
import { TempleGatesService } from "../../catalog/index.js";
import { PassTokenService } from "../../passes/index.js";
import { addDays, istToday } from "../../scheduling/index.js";
import { checkIns } from "../infra/schema.js";
import { and, eq } from "drizzle-orm";

type Actor = Pick<Principal, "userId" | "email">;
type Method = "QR" | "MANUAL";

const MESSAGES: Record<ScanResult, string> = {
  VALID: "Valid pass",
  ALREADY_USED: "Everyone on this pass has already entered",
  CANCELLED: "This booking was cancelled",
  NO_SHOW: "This booking was marked as not attended",
  TOO_EARLY: "Too early: the gate window has not opened yet",
  TOO_LATE: "Too late: the gate window has closed",
  WRONG_TEMPLE: "This pass is for a different temple",
  INVALID: "Not a valid pass",
  NOT_FOUND: "No booking with this reference at this temple",
};

interface Evaluation {
  result: ScanResult;
  method: Method;
  booking: AdmissionView | null;
}

/**
 * Gate check-in (LLD §5). Order: parse → signature/key → temple → booking → status → window → remaining.
 * `verify` changes nothing (refusals are logged); `admit` re-evaluates under a row lock and records the
 * admission atomically, so the same pass can never admit more people than it holds, even from two gates
 * at once.
 */
@Injectable()
export class CheckInService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(BookingService) private readonly bookings: BookingService,
    @Inject(PassTokenService) private readonly passes: PassTokenService,
    @Inject(TempleGatesService) private readonly gates: TempleGatesService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  /**
   * The day's pack for offline scanning (ADR-037): verification keys and bookings without names. Only
   * today and tomorrow (IST) can be downloaded; each download is audited.
   */
  async offlinePack(templeId: string, staff: Actor, date?: string): Promise<OfflinePack> {
    const now = this.clock.now();
    const today = istToday(now);
    const day = date ?? today;
    if (day !== today && day !== addDays(today, 1)) {
      throw new AppException(
        "VALIDATION_FAILED",
        400,
        "Only today or tomorrow",
        "An offline list can be downloaded for today or tomorrow only.",
        [{ path: "date", message: "Today or tomorrow (IST)" }],
      );
    }
    const [keys, bookings] = await Promise.all([
      this.passes.verificationKeys(),
      this.bookings.offlineRoster(templeId, day),
    ]);
    await this.db.transaction((tx) =>
      this.audit.record(tx, {
        actor: staff,
        templeId,
        action: "checkin.offline_pack_downloaded",
        entity: "temple",
        entityId: templeId,
        after: { date: day, bookings: bookings.length },
      }),
    );
    return { templeId, date: day, generatedAt: now.toISOString(), keys, bookings };
  }

  async verify(templeId: string, staff: Actor, body: VerifyScanBody): Promise<ScanOutcome> {
    await this.assertGate(templeId, body.gateId);
    return this.db.transaction(async (tx) => {
      const ev = await this.evaluate(tx, templeId, body.code, false);
      if (ev.result !== "VALID") await this.log(tx, templeId, staff, ev, 0, body.gateId, undefined);
      return this.outcome(tx, ev, null);
    });
  }

  /** Runs inside the idempotency transaction of the request. */
  async admit(tx: Tx, templeId: string, staff: Actor, body: AdmitBody): Promise<ScanOutcome> {
    await this.assertGate(templeId, body.gateId);
    const ev = await this.evaluate(tx, templeId, body.code, true);
    if (ev.result !== "VALID") {
      await this.log(tx, templeId, staff, ev, 0, body.gateId, body.deviceId);
      return this.outcome(tx, ev, null);
    }
    const remaining = ev.booking!.pax - ev.booking!.admitted;
    if (body.admit > remaining) {
      throw new AppException(
        "VALIDATION_FAILED",
        422,
        "Too many people",
        `Only ${remaining} ${remaining === 1 ? "person is" : "people are"} left on this pass.`,
        [{ path: "admit", message: `At most ${remaining}` }],
      );
    }
    const admitted = await this.bookings.recordAdmission(tx, ev.booking!.id, body.admit);
    await this.log(tx, templeId, staff, ev, body.admit, body.gateId, body.deviceId);
    await this.audit.record(tx, {
      actor: staff,
      templeId,
      action: "checkin.admitted",
      entity: "booking",
      entityId: ev.booking!.id,
      after: {
        ref: ev.booking!.ref,
        admitted: body.admit,
        total: admitted,
        method: ev.method,
        gateId: body.gateId ?? null,
      },
    });
    return this.outcome(tx, { ...ev, booking: { ...ev.booking!, admitted } }, body.admit);
  }

  private async evaluate(tx: Tx, templeId: string, code: string, lock: boolean): Promise<Evaluation> {
    let ref: string;
    let method: Method;
    let exp: string | null = null;
    if (PassTokenService.looksLikeToken(code)) {
      method = "QR";
      const v = await this.passes.verify(code);
      if (!v.ok) return { result: "INVALID", method, booking: null };
      ref = v.claims.bid;
      exp = v.claims.exp;
    } else {
      method = "MANUAL";
      ref = code.replace(/[\s-]/g, "").toUpperCase();
      if (!/^[0-9A-HJKMNP-TV-Z]{10}$/.test(ref)) return { result: "NOT_FOUND", method, booking: null };
    }

    const booking = await this.bookings.findForAdmission(tx, templeId, ref, lock);
    if (!booking) {
      // A genuine signed pass that belongs to another temple: say so, but reveal nothing about it.
      if (method === "QR" && (await this.bookings.findForAdmission(tx, null, ref, false))) {
        return { result: "WRONG_TEMPLE", method, booking: null };
      }
      return { result: method === "QR" ? "INVALID" : "NOT_FOUND", method, booking: null };
    }
    if (booking.status === "CANCELLED_BY_USER" || booking.status === "CANCELLED_BY_TEMPLE")
      return { result: "CANCELLED", method, booking };
    if (booking.status === "NO_SHOW") return { result: "NO_SHOW", method, booking };
    const now = this.clock.now();
    if (now < booking.window.opensAt) return { result: "TOO_EARLY", method, booking };
    if (now > booking.window.closesAt || (exp !== null && now > new Date(exp)))
      return { result: "TOO_LATE", method, booking };
    if (booking.admitted >= booking.pax) return { result: "ALREADY_USED", method, booking };
    return { result: "VALID", method, booking };
  }

  private async outcome(tx: Tx, ev: Evaluation, admittedNow: number | null): Promise<ScanOutcome> {
    const b = ev.booking;
    let firstAdmittedAt: string | null = null;
    if (b && b.admitted > 0) {
      const [first] = await tx
        .select({ at: checkIns.scannedAt })
        .from(checkIns)
        .where(and(eq(checkIns.bookingId, b.id), eq(checkIns.result, "VALID")))
        .orderBy(checkIns.scannedAt)
        .limit(1);
      firstAdmittedAt = first?.at.toISOString() ?? null;
    }
    return {
      result: ev.result,
      message: admittedNow
        ? `Admitted ${admittedNow} ${admittedNow === 1 ? "person" : "people"}`
        : MESSAGES[ev.result],
      method: ev.method,
      booking: b
        ? {
            ref: b.ref,
            status: b.status,
            darshanTypeName: b.darshanTypeName,
            localDate: b.localDate,
            localStart: b.localStart,
            localEnd: b.localEnd,
            pax: b.pax,
            admitted: b.admitted,
            remaining: Math.max(0, b.pax - b.admitted),
            attendees: b.attendees,
            demo: b.demo,
          }
        : null,
      window: b
        ? { opensAt: b.window.opensAt.toISOString(), closesAt: b.window.closesAt.toISOString() }
        : null,
      firstAdmittedAt,
      admittedNow,
    };
  }

  private async log(
    tx: Tx,
    templeId: string,
    staff: Actor,
    ev: Evaluation,
    admitted: number,
    gateId: string | undefined,
    deviceId: string | undefined,
  ) {
    await tx.insert(checkIns).values({
      templeId,
      bookingId: ev.booking?.id ?? null,
      gateId: gateId ?? null,
      admitted,
      result: ev.result,
      method: ev.method,
      staffUserId: staff.userId,
      deviceId: deviceId ?? null,
      scannedAt: this.clock.now(),
    });
  }

  private async assertGate(templeId: string, gateId: string | undefined) {
    if (gateId && !(await this.gates.isActiveGate(templeId, gateId))) {
      throw new AppException(
        "VALIDATION_FAILED",
        400,
        "Unknown gate",
        "Choose one of this temple's entry gates.",
        [{ path: "gateId", message: "Not an active gate of this temple" }],
      );
    }
  }
}
