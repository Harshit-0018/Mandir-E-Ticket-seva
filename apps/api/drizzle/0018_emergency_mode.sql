CREATE TABLE "temple_emergencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"message" text NOT NULL,
	"pause_id" uuid NOT NULL,
	"started_by" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by" uuid,
	"end_message" text,
	"notified_push" integer DEFAULT 0 NOT NULL,
	"notified_email" integer DEFAULT 0 NOT NULL,
	"notified_whatsapp" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "temple_emergencies_end_ck" CHECK (("temple_emergencies"."ended_at" is null) = ("temple_emergencies"."ended_by" is null)),
	CONSTRAINT "temple_emergencies_message_ck" CHECK (char_length("temple_emergencies"."message") between 5 and 500)
);
--> statement-breakpoint
ALTER TABLE "temple_emergencies" ADD CONSTRAINT "temple_emergencies_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temple_emergencies" ADD CONSTRAINT "temple_emergencies_pause_id_booking_pauses_id_fk" FOREIGN KEY ("pause_id") REFERENCES "public"."booking_pauses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temple_emergencies" ADD CONSTRAINT "temple_emergencies_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temple_emergencies" ADD CONSTRAINT "temple_emergencies_ended_by_users_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "temple_emergencies_one_active_uq" ON "temple_emergencies" USING btree ("temple_id") WHERE "temple_emergencies"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "temple_emergencies_temple_idx" ON "temple_emergencies" USING btree ("temple_id","started_at");--> statement-breakpoint
-- Same temple isolation as every other temple table (ADR-043).
ALTER TABLE temple_emergencies ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE temple_emergencies FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_scope ON temple_emergencies
  USING (mds_scope_allows(temple_id)) WITH CHECK (mds_scope_allows(temple_id));--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mds_tenant') THEN
    GRANT SELECT, INSERT, UPDATE ON temple_emergencies TO mds_tenant;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'grant to mds_tenant skipped (%)', SQLERRM;
END $$;
