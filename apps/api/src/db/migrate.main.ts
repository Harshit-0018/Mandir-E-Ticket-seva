/** Usage: DATABASE_URL=... node dist/db/migrate.main.js */
import { runMigrations } from "./migrate.js";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
try {
  await runMigrations(url);
  console.warn("Migrations applied.");
} catch (err) {
  console.error(err);
  process.exit(1);
}
