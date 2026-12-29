/**
 * Usage: DATABASE_URL=... node dist/cli/seed-demo.main.js
 * Seeds fictional DEMO temples (never real ones). Needs the usual API environment variables.
 */
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { eq } from "drizzle-orm";
import { assertDemoSetupAllowed } from "../config/env.js";
import { AppModule } from "../app.module.js";
import { DRIZZLE, type Database } from "../infra/database/database.module.js";
import { users } from "../modules/identity/infra/schema.js";
import { bootstrapPlatformAdmin } from "./bootstrap-admin.js";
import { seedDemoCrowd, seedDemoSchedules, seedDemoTemples } from "./seed-demo.js";

const SEED_EMAIL = "demo-seed@mandirdarshanseva.local";
assertDemoSetupAllowed(process.env);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
await bootstrapPlatformAdmin(url, SEED_EMAIL);
const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error", "warn"] });
try {
  const db = app.get<Database>(DRIZZLE);
  const [u] = await db.select().from(users).where(eq(users.email, SEED_EMAIL));
  const actor = {
    userId: u!.id,
    email: SEED_EMAIL,
    name: "Demo seed",
    platformRoles: ["platform_admin" as const],
  };
  const created = await seedDemoTemples(app, actor);
  const schedules = await seedDemoSchedules(app, actor);
  const crowd = await seedDemoCrowd(app, actor);
  console.warn(created.length ? `Seeded temples: ${created.join(", ")}` : "Demo temples already present.");
  console.warn(
    schedules.length ? `Seeded schedules: ${schedules.join(", ")}` : "Demo schedules already present.",
  );
  console.warn(`Simulated crowd data (labelled SIMULATED): ${crowd.join(", ") || "none"}`);
} finally {
  await app.close();
}
