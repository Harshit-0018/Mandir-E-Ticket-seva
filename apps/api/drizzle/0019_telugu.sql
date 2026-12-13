ALTER TABLE "users" DROP CONSTRAINT "users_locale_valid";--> statement-breakpoint
ALTER TABLE "push_devices" DROP CONSTRAINT "push_devices_locale_ck";--> statement-breakpoint
ALTER TABLE "festival_temples" ADD COLUMN "note_te" text;--> statement-breakpoint
ALTER TABLE "festivals" ADD COLUMN "name_te" text;--> statement-breakpoint
ALTER TABLE "festivals" ADD COLUMN "description_te" text;--> statement-breakpoint
ALTER TABLE "festivals" ADD COLUMN "date_note_te" text;--> statement-breakpoint
ALTER TABLE "darshan_types" ADD COLUMN "name_te" text;--> statement-breakpoint
ALTER TABLE "darshan_types" ADD COLUMN "description_te" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_locale_valid" CHECK ("users"."preferred_locale" in ('en', 'hi', 'ta', 'te'));--> statement-breakpoint
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_locale_ck" CHECK ("push_devices"."locale" in ('en','hi','ta','te'));--> statement-breakpoint
-- R4 Telugu: Telugu text columns are nullable and fall back to English. Demo darshan types get their Telugu
-- names here because the demo loader never updates temples that already exist.
UPDATE "darshan_types" SET "name_te" = CASE "code" WHEN 'general' THEN 'సాధారణ దర్శనం' WHEN 'aarti' THEN 'సాయంత్రం హారతి' WHEN 'special' THEN 'ప్రత్యేక దర్శనం (రుసుము)' END
 WHERE "name_te" IS NULL AND "code" IN ('general', 'aarti', 'special')
   AND "temple_id" IN (SELECT "id" FROM "temples" WHERE "slug" LIKE 'demo-%');
