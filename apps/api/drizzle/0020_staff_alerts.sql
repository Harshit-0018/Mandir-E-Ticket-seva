CREATE TABLE "staff_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"gate_id" uuid,
	"note" text,
	"raised_by" uuid NOT NULL,
	"raised_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	CONSTRAINT "staff_alerts_kind_ck" CHECK ("staff_alerts"."kind" in ('CROWD_SURGE','MEDICAL','SECURITY','LOST_PERSON','SCANNER_PROBLEM','OTHER')),
	CONSTRAINT "staff_alerts_note_ck" CHECK ("staff_alerts"."note" is null or char_length("staff_alerts"."note") <= 300),
	CONSTRAINT "staff_alerts_resolved_ck" CHECK (("staff_alerts"."resolved_at" is null) = ("staff_alerts"."resolved_by" is null))
);
--> statement-breakpoint
ALTER TABLE "staff_alerts" ADD CONSTRAINT "staff_alerts_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_alerts" ADD CONSTRAINT "staff_alerts_gate_id_temple_gates_id_fk" FOREIGN KEY ("gate_id") REFERENCES "public"."temple_gates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_alerts" ADD CONSTRAINT "staff_alerts_raised_by_users_id_fk" FOREIGN KEY ("raised_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_alerts" ADD CONSTRAINT "staff_alerts_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_alerts_temple_idx" ON "staff_alerts" USING btree ("temple_id","raised_at");--> statement-breakpoint
-- Same temple isolation as every other temple table (ADR-043).
ALTER TABLE staff_alerts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE staff_alerts FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_scope ON staff_alerts
  USING (mds_scope_allows(temple_id)) WITH CHECK (mds_scope_allows(temple_id));--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mds_tenant') THEN
    GRANT SELECT, INSERT, UPDATE ON staff_alerts TO mds_tenant;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'grant to mds_tenant skipped (%)', SQLERRM;
END $$;
