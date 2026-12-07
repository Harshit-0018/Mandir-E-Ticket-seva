/**
 * Usage: DATABASE_URL=... node dist/cli/seed-temples.main.js
 * Publishes the real temples — founder-verified and team-researched (INFO_ONLY / EXTERNAL_OFFICIAL; link-out only, no bookings here).
 */
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { eq } from "drizzle-orm";
import { AppModule } from "../app.module.js";
import { DRIZZLE, type Database } from "../infra/database/database.module.js";
import { users } from "../modules/identity/infra/schema.js";
import { bootstrapPlatformAdmin } from "./bootstrap-admin.js";
import { seedRealTemples } from "./seed-temples.js";

const SEED_EMAIL = "content-seed@mandirdarshanseva.local";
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
    name: "Content seed",
    platformRoles: ["platform_admin" as const],
  };
  const created = await seedRealTemples(app, actor);
  console.warn(
    created.length ? `Published temples: ${created.join(", ")}` : "All verified temples already present.",
  );
} finally {
  await app.close();
}
