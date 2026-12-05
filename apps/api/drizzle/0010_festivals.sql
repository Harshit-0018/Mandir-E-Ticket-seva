-- R3 festival calendar (ADR-039). Reviewed by hand: date range, kind, date basis and https sources are checked
-- in the database; temple links are by slug so they apply to every year of a festival.
CREATE TABLE "festival_temples" (
	"festival_key" text NOT NULL,
	"temple_slug" text NOT NULL,
	"note_en" text NOT NULL,
	"note_hi" text NOT NULL,
	CONSTRAINT "festival_temples_festival_key_temple_slug_pk" PRIMARY KEY("festival_key","temple_slug")
);
--> statement-breakpoint
CREATE TABLE "festivals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"key" text NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"kind" text NOT NULL,
	"regions" text[] DEFAULT '{}'::text[] NOT NULL,
	"description_en" text NOT NULL,
	"description_hi" text NOT NULL,
	"busy" boolean DEFAULT false NOT NULL,
	"date_basis" text NOT NULL,
	"date_note_en" text,
	"date_note_hi" text,
	"source_title" text NOT NULL,
	"source_url" text NOT NULL,
	"verified_at" date NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "festivals_slug_unique" UNIQUE("slug"),
	CONSTRAINT "festivals_dates_ck" CHECK ("festivals"."ends_on" >= "festivals"."starts_on" and "festivals"."ends_on" - "festivals"."starts_on" <= 15),
	CONSTRAINT "festivals_kind_ck" CHECK ("festivals"."kind" in ('NATIONAL','REGIONAL','TEMPLE')),
	CONSTRAINT "festivals_basis_ck" CHECK ("festivals"."date_basis" in ('PANCHANG','ANNOUNCED','EXPECTED')),
	CONSTRAINT "festivals_source_ck" CHECK ("festivals"."source_url" like 'https://%'),
	CONSTRAINT "festivals_key_ck" CHECK ("festivals"."key" ~ '^[a-z0-9-]{1,60}$')
);
--> statement-breakpoint
CREATE INDEX "festival_temples_slug_idx" ON "festival_temples" USING btree ("temple_slug");--> statement-breakpoint
CREATE INDEX "festivals_dates_idx" ON "festivals" USING btree ("starts_on");--> statement-breakpoint
CREATE INDEX "festivals_key_idx" ON "festivals" USING btree ("key");