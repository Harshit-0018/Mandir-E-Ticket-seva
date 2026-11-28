/**
 * Usage: DATABASE_URL=... node dist/cli/seed-demo.main.js
 * Seeds fictional DEMO temples (never real ones). Needs the usual API environment variables.
 */
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { eq } from "drizzle-orm";
import { AppModule } from "../app.module.js";
import { DRIZZLE, type Database } from "../infra/database/database.module.js";
import { users } from "../modules/identity/infra/schema.js";
import { bootstrapPlatformAdmin } from "./bootstrap-admin.js";
import { seedDemoTemples } from "./seed-demo.js";

const SEED_EMAIL = "demo-seed@mandirdarshanseva.local";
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
  const created = await seedDemoTemples(app, {
    userId: u!.id,
    email: SEED_EMAIL,
    name: "Demo seed",
    platformRoles: ["platform_admin"],
  });
  console.warn(created.length ? `Seeded: ${created.join(", ")}` : "Demo temples already present.");
} finally {
  await app.close();
}
