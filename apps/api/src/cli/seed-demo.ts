import type { INestApplicationContext } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { DRIZZLE, type Database } from "../infra/database/database.module.js";
import type { Principal } from "../common/auth/principal.js";
import { ContentService } from "../modules/catalog/index.js";
import { TenancyService } from "../modules/tenancy/index.js";
import { temples } from "../modules/tenancy/infra/schema.js";
import { CreateTemplatesBody, DarshanTypeInput, ScheduleExceptionInput } from "@mds/contracts";
import { and } from "drizzle-orm";
import { Clock } from "../common/clock.js";
import { CrowdSettingsService, SimulatorService } from "../modules/crowd/index.js";
import { ScheduleService } from "../modules/scheduling/index.js";
import { darshanTypes } from "../modules/scheduling/infra/schema.js";
import { addDays, istToday } from "../modules/scheduling/domain/materialiser.js";
import { DEMO_SCHEDULES, DEMO_TEMPLES } from "./demo-content.js";

/**
 * Creates the demo temples through the real workflow (create → draft → submit → approve),
 * so validation, audit entries and the publish projection apply exactly as in production.
 * Idempotent: temples whose slug already exists are skipped.
 */
export async function seedDemoTemples(app: INestApplicationContext, actor: Principal): Promise<string[]> {
  const db = app.get<Database>(DRIZZLE);
  const tenancy = app.get(TenancyService);
  const content = app.get(ContentService);
  const created: string[] = [];
  for (const demo of DEMO_TEMPLES) {
    const [existing] = await db.select({ id: temples.id }).from(temples).where(eq(temples.slug, demo.slug));
    if (existing) continue;
    const temple = await tenancy.createTemple(actor, {
      slug: demo.slug,
      name: demo.name,
      bookingMode: "DEMO",
    });
    await content.saveDraft(temple.id, actor, demo.content as Record<string, unknown>);
    const state = await content.submit(temple.id, actor);
    await content.review(state.working!.id, actor, { decision: "approve", comment: "Demo seed" });
    created.push(demo.slug);
  }
  return created;
}

/**
 * Adds the fictional darshan schedules to the demo temples and activates them, which generates slots.
 * Idempotent: darshan types whose code already exists for the temple are skipped.
 */
export async function seedDemoSchedules(app: INestApplicationContext, actor: Principal): Promise<string[]> {
  const db = app.get<Database>(DRIZZLE);
  const schedule = app.get(ScheduleService);
  const today = istToday(app.get(Clock).now());
  const created: string[] = [];
  for (const [slug, entries] of Object.entries(DEMO_SCHEDULES)) {
    const [temple] = await db.select({ id: temples.id }).from(temples).where(eq(temples.slug, slug));
    if (!temple) continue;
    for (const entry of entries) {
      const input = DarshanTypeInput.parse(entry.type);
      const [exists] = await db
        .select({ id: darshanTypes.id })
        .from(darshanTypes)
        .where(and(eq(darshanTypes.templeId, temple.id), eq(darshanTypes.code, input.code)));
      if (exists) continue;
      const type = await schedule.createType(temple.id, actor, input);
      for (const w of entry.windows)
        await schedule.addTemplates(temple.id, type.id, actor, CreateTemplatesBody.parse(w));
      if (entry.exception) {
        const { inDays, ...rest } = entry.exception;
        await schedule.addException(
          temple.id,
          type.id,
          actor,
          ScheduleExceptionInput.parse({ ...rest, date: addDays(today, inDays) }),
        );
      }
      await schedule.setStatus(temple.id, type.id, actor, "ACTIVE");
      created.push(`${slug}/${input.code}`);
    }
  }
  return created;
}

/**
 * Demo crowd data (M6): level thresholds and eight weeks of SIMULATED history for every demo temple, through
 * the real simulator (DEMO temples only; labelled SIMULATED end to end). The worker keeps it live afterwards.
 * Idempotent: existing simulated ticks are skipped and settings are only set when missing.
 */
/** Alert thresholds of the demo temples (minutes of waiting for Yellow / Orange / Red). */
export const DEMO_ALERT_WAIT_MINUTES = { yellow: 25, orange: 40, red: 55 } as const;

export async function seedDemoCrowd(app: INestApplicationContext, actor: Principal): Promise<string[]> {
  const db = app.get<Database>(DRIZZLE);
  const settings = app.get(CrowdSettingsService);
  const simulator = app.get(SimulatorService);
  const done: string[] = [];
  for (const demo of DEMO_TEMPLES) {
    const [temple] = await db
      .select({ id: temples.id, mode: temples.bookingMode })
      .from(temples)
      .where(eq(temples.slug, demo.slug));
    if (temple?.mode !== "DEMO") continue;
    const current = await settings.get(temple.id);
    if (!current.levelThresholds || !current.alertWaitMinutes) {
      await settings.update(temple.id, actor, {
        nominalThroughputPerMinute: 20,
        freshnessMinutes: 30,
        levelThresholds: current.levelThresholds ?? { moderate: 150, high: 350, veryHigh: 600 },
        // Demo temples are small: lower waiting-time alert thresholds so the vigilance scale is visible (R3).
        alertWaitMinutes: current.alertWaitMinutes ?? DEMO_ALERT_WAIT_MINUTES,
      });
    }
    const r = await simulator.backfill(temple.id, actor, 56);
    done.push(`${demo.slug} (+${r.observations} simulated observations)`);
  }
  return done;
}
