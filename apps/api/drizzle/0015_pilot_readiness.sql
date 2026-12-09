CREATE TABLE "temple_authorisations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"scope" text NOT NULL,
	"signatory_name" text NOT NULL,
	"signatory_role" text NOT NULL,
	"document_ref" text NOT NULL,
	"signed_on" date NOT NULL,
	"valid_until" date,
	"notes" text,
	"recorded_by" uuid,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	"revoke_reason" text,
	CONSTRAINT "temple_authorisations_scope_valid" CHECK ("temple_authorisations"."scope" in ('BOOKING','CROWD_DATA','CONTENT')),
	CONSTRAINT "temple_authorisations_dates_valid" CHECK ("temple_authorisations"."valid_until" is null or "temple_authorisations"."valid_until" >= "temple_authorisations"."signed_on"),
	CONSTRAINT "temple_authorisations_revoke_complete" CHECK (("temple_authorisations"."revoked_at" is null and "temple_authorisations"."revoke_reason" is null) or ("temple_authorisations"."revoked_at" is not null and "temple_authorisations"."revoke_reason" is not null))
);
--> statement-breakpoint
CREATE TABLE "temple_join_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_name" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"contact_name" text NOT NULL,
	"contact_role" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"interests" text[] NOT NULL,
	"message" text,
	"locale" text DEFAULT 'en' NOT NULL,
	"status" text DEFAULT 'NEW' NOT NULL,
	"staff_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	CONSTRAINT "temple_join_requests_status_valid" CHECK ("temple_join_requests"."status" in ('NEW','CONTACTED','ONBOARDED','CLOSED'))
);
--> statement-breakpoint
ALTER TABLE "temple_authorisations" ADD CONSTRAINT "temple_authorisations_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temple_authorisations" ADD CONSTRAINT "temple_authorisations_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temple_authorisations" ADD CONSTRAINT "temple_authorisations_revoked_by_users_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temple_join_requests" ADD CONSTRAINT "temple_join_requests_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "temple_authorisations_temple_idx" ON "temple_authorisations" USING btree ("temple_id","scope");--> statement-breakpoint
CREATE INDEX "temple_join_requests_status_idx" ON "temple_join_requests" USING btree ("status","created_at");--> statement-breakpoint
-- Hand-written (ADR-046): a temple may be NATIVE (take bookings on this platform) only while it has an active
-- BOOKING authorisation. Active = not revoked and not past valid_until (India Standard Time).
CREATE OR REPLACE FUNCTION mds_temple_booking_authorised(p_temple uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM temple_authorisations a
    WHERE a.temple_id = p_temple AND a.scope = 'BOOKING' AND a.revoked_at IS NULL
      AND (a.valid_until IS NULL OR a.valid_until >= (now() AT TIME ZONE 'Asia/Kolkata')::date)
  )
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION mds_temples_native_needs_authorisation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.booking_mode = 'NATIVE' AND (TG_OP = 'INSERT' OR OLD.booking_mode IS DISTINCT FROM 'NATIVE')
     AND NOT mds_temple_booking_authorised(NEW.id) THEN
    RAISE EXCEPTION 'temple % has no active booking authorisation', NEW.id
      USING ERRCODE = 'check_violation', CONSTRAINT = 'temples_native_requires_authorisation';
  END IF;
  IF (TG_OP = 'UPDATE') AND (OLD.booking_mode = 'DEMO') <> (NEW.booking_mode = 'DEMO') THEN
    RAISE EXCEPTION 'a demo temple cannot become real, or the reverse'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'temples_demo_is_permanent';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER temples_native_needs_authorisation BEFORE INSERT OR UPDATE OF booking_mode ON temples
  FOR EACH ROW EXECUTE FUNCTION mds_temples_native_needs_authorisation();--> statement-breakpoint
-- Authorisations are a record: never deleted; only the revocation fields may be filled in, once.
CREATE OR REPLACE FUNCTION mds_temple_authorisations_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'temple authorisations are kept; revoke instead' USING ERRCODE = 'check_violation',
      CONSTRAINT = 'temple_authorisations_append_only';
  END IF;
  IF OLD.revoked_at IS NOT NULL
     OR (NEW.temple_id, NEW.scope, NEW.signatory_name, NEW.signatory_role, NEW.document_ref, NEW.signed_on,
         NEW.valid_until, NEW.notes, NEW.recorded_by, NEW.recorded_at)
        IS DISTINCT FROM
        (OLD.temple_id, OLD.scope, OLD.signatory_name, OLD.signatory_role, OLD.document_ref, OLD.signed_on,
         OLD.valid_until, OLD.notes, OLD.recorded_by, OLD.recorded_at) THEN
    RAISE EXCEPTION 'temple authorisations cannot be edited; record a new one' USING ERRCODE = 'check_violation',
      CONSTRAINT = 'temple_authorisations_append_only';
  END IF;
  -- Revoking the last active booking authorisation of a NATIVE temple would leave it booking without permission.
  IF NEW.revoked_at IS NOT NULL AND NEW.scope = 'BOOKING'
     AND (SELECT booking_mode FROM temples WHERE id = NEW.temple_id) = 'NATIVE'
     AND NOT EXISTS (
       SELECT 1 FROM temple_authorisations a
       WHERE a.temple_id = NEW.temple_id AND a.scope = 'BOOKING' AND a.id <> NEW.id AND a.revoked_at IS NULL
         AND (a.valid_until IS NULL OR a.valid_until >= (now() AT TIME ZONE 'Asia/Kolkata')::date)
     ) THEN
    RAISE EXCEPTION 'switch the temple off online booking before revoking its last booking authorisation'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'temples_native_requires_authorisation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER temple_authorisations_guard BEFORE UPDATE OR DELETE ON temple_authorisations
  FOR EACH ROW EXECUTE FUNCTION mds_temple_authorisations_guard();--> statement-breakpoint
-- Same temple isolation as every other temple table (ADR-043).
ALTER TABLE temple_authorisations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE temple_authorisations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_scope ON temple_authorisations
  USING (mds_scope_allows(temple_id)) WITH CHECK (mds_scope_allows(temple_id));--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mds_tenant') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON temple_authorisations, temple_join_requests TO mds_tenant;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'grant to mds_tenant skipped (%)', SQLERRM;
END $$;
