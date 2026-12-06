import { Inject, Injectable } from "@nestjs/common";
import {
  CROWD_ALERT_RAISED_EVENT,
  CROWD_MAX_AGE_HOURS,
  type CrowdAlert,
  type CrowdAlertKind,
  type CrowdAlertList,
  CrowdAlertParams,
  type CrowdAlertRaisedPayload,
  type CrowdLevel,
  type DataClass,
  DEFAULT_ALERT_WAIT_MINUTES,
  type PublicCrowdAlert,
  type Vigilance,
  VIGILANCE_ORDER,
  vigilanceForWait,
  type ZoneCrowd,
} from "@mds/contracts";
import { and, desc, eq, gt, gte, inArray, isNull, lte, or } from "drizzle-orm";
import { AppException } from "../../../common/app-exception.js";
import type { Principal } from "../../../common/auth/principal.js";
import { Clock } from "../../../common/clock.js";
import { DRIZZLE, type Database } from "../../../infra/database/database.module.js";
import type { Tx } from "../../../infra/database/transaction.js";
import { LiveBus } from "../../../infra/live/live.module.js";
import { AuditService } from "../../audit/index.js";
import { templeGates } from "../../catalog/infra/schema.js";
import { users } from "../../identity/infra/schema.js";
import { OutboxWriter } from "../../outbox/index.js";
import { addDays, istToday } from "../../scheduling/index.js";
import { temples } from "../../tenancy/infra/schema.js";
import { crowdAlerts, crowdSnapshots, dataSources } from "../infra/schema.js";
import { CrowdSettingsService } from "./crowd-settings.service.js";
import { FORECAST_STALE_MS, ForecastService, istDayEnd, istHour, ref } from "./forecast.service.js";
import { ObservationService } from "./observation.service.js";

type Actor = Pick<Principal, "userId" | "email">;
type AlertRow = typeof crowdAlerts.$inferSelect;

/** An easing notice stays up this long after a crowd alert ends. */
export const EASING_MINUTES = 60;
/** Festival-peak warnings appear this many days ahead. */
export const FESTIVAL_DAYS_AHEAD = 7;
/** Forecast-peak warnings cover today and the next two days. */
export const FORECAST_DAYS_AHEAD = 2;
/** A temple's devotees get at most one "crowd rising" push in this window (escalation to Red excepted). */
const RISING_PUSH_GAP_MS = 2 * 3_600_000;
const NO_GATE = "00000000-0000-0000-0000-000000000000";

const KIND_ORDER: Record<CrowdAlertKind, number> = {
  CROWD_RISING: 0,
  FORECAST_PEAK: 1,
  FESTIVAL_PEAK: 2,
  CROWD_EASING: 3,
};

const rank = (v: Vigilance) => VIGILANCE_ORDER.indexOf(v);

interface TempleFacts {
  id: string;
  slug: string;
  name: string;
  demo: boolean;
  simulated: boolean;
  thresholds: { yellow: number; orange: number; red: number };
}

/**
 * Crowd alerts on the four-colour vigilance scale (R3, ADR-042). The worker evaluates them:
 *  - live: from the latest fresh snapshot of every zone — CROWD_RISING at Orange or Red, then CROWD_EASING
 *    for an hour when it drops back; resolved without a notice when the readings go stale;
 *  - planned: FESTIVAL_PEAK for the temple's own and busy national festivals in the next week, and
 *    FORECAST_PEAK for Orange/Red hours in the stored forecast for the next three days.
 * Alerts are resolved, never deleted. Raising (or escalating to Red) pushes once to people booked that day.
 */
@Injectable()
export class AlertService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(LiveBus) private readonly live: LiveBus,
    @Inject(OutboxWriter) private readonly outbox: OutboxWriter,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CrowdSettingsService) private readonly settings: CrowdSettingsService,
    @Inject(ObservationService) private readonly observations: ObservationService,
    @Inject(ForecastService) private readonly forecasts: ForecastService,
  ) {}

  // ---------- read ----------

  /** Alerts in effect now, most serious first. */
  async active(templeId: string): Promise<CrowdAlert[]> {
    const now = this.clock.now();
    const rows = await this.select(
      and(
        eq(crowdAlerts.templeId, templeId),
        isNull(crowdAlerts.resolvedAt),
        lte(crowdAlerts.startsAt, now),
        or(isNull(crowdAlerts.endsAt), gt(crowdAlerts.endsAt, now)),
      ),
    );
    return sortAlerts(rows);
  }

  async publicActive(templeId: string): Promise<PublicCrowdAlert[]> {
    return (await this.active(templeId)).map((a) => ({
      id: a.id,
      kind: a.kind,
      vigilance: a.vigilance,
      dataClass: a.dataClass,
      gate: a.gate,
      params: a.params,
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      updatedAt: a.updatedAt,
    }));
  }

  async list(templeId: string, state: "active" | "recent"): Promise<CrowdAlertList> {
    if (state === "active") return { items: await this.active(templeId) };
    const since = new Date(this.clock.now().getTime() - 7 * 86_400_000);
    const rows = await this.select(
      and(eq(crowdAlerts.templeId, templeId), gte(crowdAlerts.createdAt, since)),
    );
    return { items: rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100) };
  }

  async acknowledge(templeId: string, id: string, actor: Actor, requestId?: string): Promise<CrowdAlert> {
    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(crowdAlerts)
        .set({ acknowledgedAt: now, acknowledgedBy: actor.userId })
        .where(
          and(eq(crowdAlerts.id, id), eq(crowdAlerts.templeId, templeId), isNull(crowdAlerts.acknowledgedAt)),
        )
        .returning({ id: crowdAlerts.id, kind: crowdAlerts.kind, vigilance: crowdAlerts.vigilance });
      if (!row) {
        const [exists] = await tx
          .select({ id: crowdAlerts.id })
          .from(crowdAlerts)
          .where(and(eq(crowdAlerts.id, id), eq(crowdAlerts.templeId, templeId)));
        if (!exists) throw new AppException("NOT_FOUND", 404, "Alert not found");
        return; // already acknowledged: idempotent
      }
      await this.audit.record(tx, {
        actor,
        templeId,
        action: "crowd.alert_acknowledged",
        entity: "crowd_alert",
        entityId: id,
        after: { kind: row.kind, vigilance: row.vigilance },
        requestId,
      });
    });
    const [a] = await this.select(eq(crowdAlerts.id, id));
    return a!;
  }

  private async select(where: ReturnType<typeof and>): Promise<CrowdAlert[]> {
    const rows = await this.db
      .select({ a: crowdAlerts, gateName: templeGates.name, ackEmail: users.email })
      .from(crowdAlerts)
      .leftJoin(templeGates, eq(templeGates.id, crowdAlerts.gateId))
      .leftJoin(users, eq(users.id, crowdAlerts.acknowledgedBy))
      .where(where)
      .orderBy(desc(crowdAlerts.createdAt))
      .limit(200);
    return rows.map((r) => alertDto(r.a, r.gateName, r.ackEmail));
  }

  // ---------- evaluate (worker) ----------

  /** Live alerts for every temple with recent readings or an open live alert. Returns temples changed. */
  async sweepLive(): Promise<number> {
    const now = this.clock.now();
    const recent = await this.db
      .selectDistinct({ templeId: crowdSnapshots.templeId })
      .from(crowdSnapshots)
      .where(gte(crowdSnapshots.asOf, new Date(now.getTime() - CROWD_MAX_AGE_HOURS * 3_600_000)));
    const open = await this.db
      .selectDistinct({ templeId: crowdAlerts.templeId })
      .from(crowdAlerts)
      .where(
        and(isNull(crowdAlerts.resolvedAt), inArray(crowdAlerts.kind, ["CROWD_RISING", "CROWD_EASING"])),
      );
    let n = 0;
    for (const id of new Set([...recent, ...open].map((r) => r.templeId))) {
      if (await this.evaluateLive(id)) n++;
    }
    return n;
  }

  /** Festival and forecast warnings for every published temple. Returns temples changed. */
  async sweepPlanned(): Promise<number> {
    const rows = await this.db.select({ id: temples.id }).from(temples).where(eq(temples.status, "ACTIVE"));
    let n = 0;
    for (const r of rows) if (await this.evaluatePlanned(r.id)) n++;
    return n;
  }

  async evaluateLive(templeId: string): Promise<boolean> {
    const t = await this.facts(templeId);
    if (!t) return false;
    const now = this.clock.now();
    const crowd = await this.observations.current(templeId);
    const fresh = crowd.zones.filter((z) => (z.wait && !z.wait.stale) || (z.level && !z.level.stale));
    const open = await this.db
      .select()
      .from(crowdAlerts)
      .where(
        and(
          eq(crowdAlerts.templeId, templeId),
          isNull(crowdAlerts.resolvedAt),
          inArray(crowdAlerts.kind, ["CROWD_RISING", "CROWD_EASING"]),
        ),
      );
    let changed = false;
    const seen = new Set<string>();
    for (const zone of fresh) {
      const key = zone.gateId ?? NO_GATE;
      seen.add(key);
      const vig = zone.vigilance ?? "GREEN";
      const params = zoneParams(zone);
      const rising = open.find((a) => a.kind === "CROWD_RISING" && (a.gateId ?? NO_GATE) === key);
      const easing = open.find((a) => a.kind === "CROWD_EASING" && (a.gateId ?? NO_GATE) === key);
      const cls: DataClass = t.simulated ? "SIMULATED" : ((zone.wait ?? zone.level)!.dataClass as DataClass);
      if (rank(vig) >= rank("ORANGE")) {
        const did = await this.db.transaction(async (tx) => {
          if (easing) await this.resolve(tx, t, easing, now, "superseded");
          if (!rising) {
            const row = await this.insert(tx, t, {
              gateId: zone.gateId,
              kind: "CROWD_RISING",
              vigilance: vig,
              dataClass: cls,
              params,
              subject: "",
              startsAt: now,
              endsAt: null,
            });
            const recentPush = await tx
              .select({ id: crowdAlerts.id })
              .from(crowdAlerts)
              .where(
                and(
                  eq(crowdAlerts.templeId, templeId),
                  eq(crowdAlerts.kind, "CROWD_RISING"),
                  gte(crowdAlerts.notifiedAt, new Date(now.getTime() - RISING_PUSH_GAP_MS)),
                ),
              )
              .limit(1);
            if (!recentPush.length) await this.notify(tx, t, row, istToday(now), zone.name);
            return true;
          } else if (rising.vigilance !== vig || !sameParams(rising.params, params)) {
            const escalatedToRed = vig === "RED" && rising.vigilance !== "RED";
            const [row] = await tx
              .update(crowdAlerts)
              .set({ vigilance: vig, params, dataClass: cls, updatedAt: now })
              .where(eq(crowdAlerts.id, rising.id))
              .returning();
            if (rising.vigilance !== vig) {
              await this.audit.record(tx, {
                actor: null,
                templeId,
                action: "crowd.alert_changed",
                entity: "crowd_alert",
                entityId: rising.id,
                before: { vigilance: rising.vigilance },
                after: { vigilance: vig },
              });
            }
            if (escalatedToRed) await this.notify(tx, t, row!, istToday(now), zone.name);
            return true;
          }
          return !!easing;
        });
        changed ||= did;
      } else if (rising) {
        changed = true;
        await this.db.transaction(async (tx) => {
          await this.resolve(tx, t, rising, now, "eased");
          if (easing) await this.resolve(tx, t, easing, now, "superseded");
          await this.insert(tx, t, {
            gateId: zone.gateId,
            kind: "CROWD_EASING",
            vigilance: vig,
            dataClass: cls,
            params,
            subject: "",
            startsAt: now,
            endsAt: new Date(now.getTime() + EASING_MINUTES * 60_000),
          });
        });
      }
    }
    for (const a of open) {
      const gone = !seen.has(a.gateId ?? NO_GATE) && a.kind === "CROWD_RISING";
      const expired = a.kind === "CROWD_EASING" && a.endsAt !== null && a.endsAt <= now;
      if (gone || expired) {
        changed = true;
        await this.db.transaction((tx) => this.resolve(tx, t, a, now, gone ? "stale" : "expired"));
      }
    }
    if (changed) this.live.publish({ templeId, type: "status" });
    return changed;
  }

  async evaluatePlanned(templeId: string): Promise<boolean> {
    const t = await this.facts(templeId);
    if (!t) return false;
    const now = this.clock.now();
    const today = istToday(now);
    const open = await this.db
      .select()
      .from(crowdAlerts)
      .where(
        and(
          eq(crowdAlerts.templeId, templeId),
          isNull(crowdAlerts.resolvedAt),
          inArray(crowdAlerts.kind, ["FESTIVAL_PEAK", "FORECAST_PEAK"]),
        ),
      );

    // What should be up now, keyed by kind + subject.
    type Want = {
      kind: "FESTIVAL_PEAK" | "FORECAST_PEAK";
      subject: string;
      vigilance: Vigilance;
      dataClass: DataClass;
      params: CrowdAlertParams;
      endsAt: Date;
      date: string;
    };
    const want = new Map<string, Want>();

    for (const f of await this.forecasts.festivalsFor(templeId, today, addDays(today, FESTIVAL_DAYS_AHEAD))) {
      // The temple's own festival: Red if it is also a busy festival, else Orange. Busy national: Yellow.
      const vig: Vigilance | null = f.templeFestival ? (f.busy ? "RED" : "ORANGE") : f.busy ? "YELLOW" : null;
      if (!vig) continue;
      const subject = `${f.key}:${f.startsOn}`;
      const date = f.startsOn < today ? today : f.startsOn;
      want.set(`FESTIVAL_PEAK|${subject}`, {
        kind: "FESTIVAL_PEAK",
        subject,
        vigilance: vig,
        dataClass: "FORECAST",
        params: { date, festival: ref(f) },
        endsAt: istDayEnd(f.endsOn),
        date,
      });
    }

    const lastOk = await this.forecasts.lastRun(templeId, "OK");
    if (lastOk && now.getTime() - lastOk.finishedAt.getTime() <= FORECAST_STALE_MS) {
      const hourNow = istHour(now);
      const rows = (await this.forecasts.range(templeId, today, addDays(today, FORECAST_DAYS_AHEAD))).filter(
        (r) => r.localDate > today || r.hour >= hourNow,
      );
      const byDay = new Map<string, typeof rows>();
      for (const r of rows) {
        if (rank(vigilanceForWait(r.p50, t.thresholds)) < rank("ORANGE")) continue;
        byDay.set(r.localDate, [...(byDay.get(r.localDate) ?? []), r]);
      }
      for (const [date, peak] of byDay) {
        const top = Math.max(...peak.map((r) => r.p50));
        want.set(`FORECAST_PEAK|${date}`, {
          kind: "FORECAST_PEAK",
          subject: date,
          vigilance: vigilanceForWait(top, t.thresholds),
          dataClass: t.simulated ? "SIMULATED" : "FORECAST",
          params: {
            date,
            fromHour: Math.min(...peak.map((r) => r.hour)),
            toHour: Math.max(...peak.map((r) => r.hour)),
            waitMax: Math.round(top),
          },
          endsAt: istDayEnd(date),
          date,
        });
      }
    }

    let changed = false;
    for (const a of open) {
      const w = want.get(`${a.kind}|${a.subject}`);
      if (!w || (a.endsAt && a.endsAt <= now)) {
        changed = true;
        await this.db.transaction((tx) => this.resolve(tx, t, a, now, w ? "ended" : "no longer expected"));
        continue;
      }
      want.delete(`${a.kind}|${a.subject}`);
      if (a.vigilance !== w.vigilance || !sameParams(a.params, w.params) || a.dataClass !== w.dataClass) {
        changed = true;
        await this.db
          .update(crowdAlerts)
          .set({ vigilance: w.vigilance, params: w.params, dataClass: w.dataClass, updatedAt: now })
          .where(eq(crowdAlerts.id, a.id));
      }
    }
    const notifiedFestivalDays = new Set(
      open
        .filter((a) => a.kind === "FESTIVAL_PEAK" && a.notifiedAt && rank(a.vigilance as Vigilance) >= 2)
        .map((a) => CrowdAlertParams.safeParse(a.params).data?.date),
    );
    for (const w of [...want.values()].sort((a, b) => KIND_ORDER[b.kind] - KIND_ORDER[a.kind])) {
      changed = true;
      await this.db.transaction(async (tx) => {
        const row = await this.insert(tx, t, {
          gateId: null,
          kind: w.kind,
          vigilance: w.vigilance,
          dataClass: w.dataClass,
          params: w.params,
          subject: w.subject,
          startsAt: now,
          endsAt: w.endsAt,
        });
        if (rank(w.vigilance) < rank("ORANGE")) return;
        // One push per day: a forecast peak on a festival day already announced is not pushed again.
        if (w.kind === "FORECAST_PEAK" && notifiedFestivalDays.has(w.date)) return;
        await this.notify(tx, t, row, w.date, null);
        if (w.kind === "FESTIVAL_PEAK") notifiedFestivalDays.add(w.date);
      });
    }
    if (changed) this.live.publish({ templeId, type: "status" });
    return changed;
  }

  // ---------- helpers ----------

  private async facts(templeId: string): Promise<TempleFacts | null> {
    const [row] = await this.db
      .select({ id: temples.id, slug: temples.slug, name: temples.name, mode: temples.bookingMode })
      .from(temples)
      .where(and(eq(temples.id, templeId), eq(temples.status, "ACTIVE")));
    if (!row) return null;
    const [sim] = await this.db
      .select({ id: dataSources.id })
      .from(dataSources)
      .where(and(eq(dataSources.templeId, templeId), eq(dataSources.isSimulated, true)))
      .limit(1);
    const s = await this.settings.get(templeId);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      demo: row.mode === "DEMO",
      simulated: !!sim,
      thresholds: s.alertWaitMinutes ?? DEFAULT_ALERT_WAIT_MINUTES,
    };
  }

  private async insert(
    tx: Tx,
    t: TempleFacts,
    v: Pick<
      AlertRow,
      "gateId" | "kind" | "vigilance" | "dataClass" | "params" | "subject" | "startsAt" | "endsAt"
    >,
  ): Promise<AlertRow> {
    const [row] = await tx
      .insert(crowdAlerts)
      .values({ ...v, templeId: t.id, createdAt: v.startsAt, updatedAt: v.startsAt })
      .returning();
    await this.audit.record(tx, {
      actor: null,
      templeId: t.id,
      action: "crowd.alert_raised",
      entity: "crowd_alert",
      entityId: row!.id,
      after: {
        kind: v.kind,
        vigilance: v.vigilance,
        dataClass: v.dataClass,
        gateId: v.gateId,
        params: v.params,
      },
    });
    return row!;
  }

  private async resolve(tx: Tx, t: TempleFacts, a: AlertRow, now: Date, reason: string): Promise<void> {
    await tx
      .update(crowdAlerts)
      .set({ resolvedAt: now, updatedAt: now })
      .where(and(eq(crowdAlerts.id, a.id), isNull(crowdAlerts.resolvedAt)));
    await this.audit.record(tx, {
      actor: null,
      templeId: t.id,
      action: "crowd.alert_resolved",
      entity: "crowd_alert",
      entityId: a.id,
      after: { kind: a.kind, reason },
    });
  }

  private async notify(
    tx: Tx,
    t: TempleFacts,
    a: AlertRow,
    localDate: string,
    gateName: string | null,
  ): Promise<void> {
    if (a.kind === "CROWD_EASING") return;
    const p = CrowdAlertParams.safeParse(a.params).data ?? {};
    const payload: CrowdAlertRaisedPayload = {
      alertId: a.id,
      templeId: t.id,
      templeSlug: t.slug,
      templeName: t.name,
      kind: a.kind as CrowdAlertRaisedPayload["kind"],
      vigilance: a.vigilance as Vigilance,
      localDate,
      gateName,
      festival: p.festival?.names ?? null,
      waitMin: p.waitMin ?? null,
      waitMax: p.waitMax ?? null,
      fromHour: p.fromHour ?? null,
      toHour: p.toHour ?? null,
      demo: t.demo || t.simulated,
    };
    await this.outbox.enqueue(tx, {
      eventType: CROWD_ALERT_RAISED_EVENT,
      aggregateType: "crowd_alert",
      aggregateId: a.id,
      templeId: t.id,
      payload,
    });
    await tx.update(crowdAlerts).set({ notifiedAt: this.clock.now() }).where(eq(crowdAlerts.id, a.id));
  }
}

function zoneParams(z: ZoneCrowd): CrowdAlertParams {
  return {
    ...(z.wait && !z.wait.stale ? { waitMin: z.wait.value.min, waitMax: z.wait.value.max } : {}),
    ...(z.level && !z.level.stale ? { level: z.level.value as CrowdLevel } : {}),
  };
}

function sameParams(a: unknown, b: CrowdAlertParams): boolean {
  return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, sortKeys(x)]),
    );
  }
  return v;
}

function sortAlerts(items: CrowdAlert[]): CrowdAlert[] {
  return items.sort(
    (a, b) =>
      rank(b.vigilance) - rank(a.vigilance) ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      (a.params.date ?? "").localeCompare(b.params.date ?? "") ||
      a.startsAt.localeCompare(b.startsAt),
  );
}

function alertDto(a: AlertRow, gateName: string | null, ackEmail: string | null): CrowdAlert {
  return {
    id: a.id,
    kind: a.kind as CrowdAlertKind,
    vigilance: a.vigilance as Vigilance,
    dataClass: a.dataClass as DataClass,
    gate: a.gateId ? { id: a.gateId, name: gateName ?? "" } : null,
    params: CrowdAlertParams.safeParse(a.params).data ?? {},
    startsAt: a.startsAt.toISOString(),
    endsAt: a.endsAt?.toISOString() ?? null,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
    resolvedAt: a.resolvedAt?.toISOString() ?? null,
    acknowledgedAt: a.acknowledgedAt?.toISOString() ?? null,
    acknowledgedBy: a.acknowledgedBy ? (ackEmail ?? "staff") : null,
  };
}
