-- R2 Tamil (ADR-041): Tamil becomes a supported language. Tamil text columns are nullable and fall back to
-- English; the festival loader fills them for festivals. Demo darshan types get their Tamil names here because
-- the demo loader never updates temples that already exist.
ALTER TABLE "users" DROP CONSTRAINT "users_locale_valid";--> statement-breakpoint
ALTER TABLE "festival_temples" ADD COLUMN "note_ta" text;--> statement-breakpoint
ALTER TABLE "festivals" ADD COLUMN "name_ta" text;--> statement-breakpoint
ALTER TABLE "festivals" ADD COLUMN "description_ta" text;--> statement-breakpoint
ALTER TABLE "festivals" ADD COLUMN "date_note_ta" text;--> statement-breakpoint
ALTER TABLE "darshan_types" ADD COLUMN "name_ta" text;--> statement-breakpoint
ALTER TABLE "darshan_types" ADD COLUMN "description_ta" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_locale_valid" CHECK ("users"."preferred_locale" in ('en', 'hi', 'ta'));--> statement-breakpoint
UPDATE "darshan_types" SET "name_ta" = CASE "code" WHEN 'general' THEN 'பொது தரிசனம்' WHEN 'aarti' THEN 'மாலை ஆரத்தி' END
 WHERE "name_ta" IS NULL AND "code" IN ('general', 'aarti')
   AND "temple_id" IN (SELECT "id" FROM "temples" WHERE "slug" LIKE 'demo-%');
