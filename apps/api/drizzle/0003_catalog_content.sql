-- M2 catalog. Reviewed: drizzle-kit quotes custom types, so geography(Point, 4326) was unquoted by hand.
CREATE TABLE "content_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"document" jsonb NOT NULL,
	"author_id" uuid,
	"reviewer_id" uuid,
	"review_comment" text,
	"submitted_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_revisions_status_valid" CHECK ("content_revisions"."status" in ('DRAFT','IN_REVIEW','REJECTED','PUBLISHED','SUPERSEDED'))
);
--> statement-breakpoint
CREATE TABLE "temple_gates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"location" geography(Point, 4326),
	"accessible" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "temple_profiles" (
	"temple_id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"document" jsonb NOT NULL,
	"location" geography(Point, 4326) NOT NULL,
	"state_code" text NOT NULL,
	"city" text NOT NULL,
	"district" text NOT NULL,
	"deities" text[] DEFAULT '{}'::text[] NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"search_text" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_log" ALTER COLUMN "at" SET DEFAULT clock_timestamp();--> statement-breakpoint
ALTER TABLE "verifications" ALTER COLUMN "id" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "content_revisions" ADD CONSTRAINT "content_revisions_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_revisions" ADD CONSTRAINT "content_revisions_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_revisions" ADD CONSTRAINT "content_revisions_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temple_gates" ADD CONSTRAINT "temple_gates_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temple_profiles" ADD CONSTRAINT "temple_profiles_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temple_profiles" ADD CONSTRAINT "temple_profiles_revision_id_content_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."content_revisions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_revisions_one_working_uq" ON "content_revisions" USING btree ("temple_id") WHERE status in ('DRAFT','IN_REVIEW','REJECTED');--> statement-breakpoint
CREATE UNIQUE INDEX "content_revisions_one_published_uq" ON "content_revisions" USING btree ("temple_id") WHERE status = 'PUBLISHED';--> statement-breakpoint
CREATE INDEX "content_revisions_review_queue_idx" ON "content_revisions" USING btree ("submitted_at") WHERE status = 'IN_REVIEW';--> statement-breakpoint
CREATE UNIQUE INDEX "temple_gates_temple_key_uq" ON "temple_gates" USING btree ("temple_id","key");--> statement-breakpoint
CREATE INDEX "temple_profiles_location_gix" ON "temple_profiles" USING gist ("location");--> statement-breakpoint
CREATE INDEX "temple_profiles_search_trgm" ON "temple_profiles" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "temple_profiles_state_idx" ON "temple_profiles" USING btree ("state_code");--> statement-breakpoint
CREATE INDEX "temple_profiles_deities_gin" ON "temple_profiles" USING gin ("deities");