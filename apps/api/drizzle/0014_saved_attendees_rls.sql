-- 0014: saved family members (name and age band only), and row-level security for tenant tables (ADR-043).
-- Hand-reviewed. RLS is defence in depth: the application already filters by temple; these policies make
-- PostgreSQL itself hide and refuse other temples' rows inside a temple-scoped request, even if a query
-- forgets the filter.
CREATE TABLE "saved_attendees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"display_name" text NOT NULL,
	"age_band" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "saved_attendees_age_ck" CHECK ("saved_attendees"."age_band" in ('CHILD','ADULT','SENIOR')),
	CONSTRAINT "saved_attendees_name_ck" CHECK (char_length("saved_attendees"."display_name") between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "saved_attendees" ADD CONSTRAINT "saved_attendees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "saved_attendees_user_idx" ON "saved_attendees" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_attendees_name_uq" ON "saved_attendees" USING btree ("user_id",lower("display_name"));
--> statement-breakpoint
-- Row-level security. `app.temple_id` is set (transaction-local) only for temple-scoped API requests;
-- when it is not set (public pages, devotees, platform staff, workers, migrations) the policy allows all
-- rows, so behaviour there is unchanged. Rows with no temple (e.g. account-level audit events) are not
-- tenant data. FORCE applies the policy to the table owner too, which is the role the API connects as.
CREATE FUNCTION mds_scope_allows(row_temple uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN coalesce(current_setting('app.temple_id', true), '') = '' THEN true
    WHEN row_temple IS NULL THEN true
    ELSE row_temple = current_setting('app.temple_id', true)::uuid
  END
$$;
--> statement-breakpoint
-- The one deliberate exception: the gate may learn that a pass belongs to *some* other temple (and nothing
-- else about it). The function clears the temple scope for its own duration only. (Not a `SET app.temple_id`
-- clause on the function: managed PostgreSQL such as Neon refuses that for non-superusers.)
CREATE FUNCTION mds_booking_ref_exists(booking_ref text) RETURNS boolean
LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  previous text := coalesce(current_setting('app.temple_id', true), '');
  found boolean;
BEGIN
  PERFORM set_config('app.temple_id', '', true);
  SELECT EXISTS (SELECT 1 FROM bookings WHERE ref = booking_ref) INTO found;
  PERFORM set_config('app.temple_id', previous, true);
  RETURN found;
END
$$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'announcements', 'audit_log', 'booking_holds', 'booking_pauses', 'bookings', 'check_ins',
    'content_revisions', 'counter_keys', 'crowd_alerts', 'crowd_forecasts', 'crowd_hourly_stats',
    'crowd_model_runs', 'crowd_observations', 'crowd_settings', 'crowd_snapshots', 'darshan_types',
    'data_sources', 'invitations', 'memberships', 'outbox', 'schedule_exceptions', 'schedule_templates',
    'slots', 'temple_gates', 'temple_profiles', 'waitlist_entries'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_scope ON %I USING (mds_scope_allows(temple_id)) WITH CHECK (mds_scope_allows(temple_id))',
      t
    );
  END LOOP;
END $$;
--> statement-breakpoint
-- Superusers and roles with BYPASSRLS ignore policies (managed Postgres owners often have BYPASSRLS), so
-- temple-scoped requests switch to this plain role for the length of their transaction (SET LOCAL ROLE).
-- If the host does not let us create roles, the migration still succeeds and the API reports row-level
-- security as inactive on the system status page instead of pretending.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mds_tenant') THEN
    CREATE ROLE mds_tenant NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT;
  END IF;
  EXECUTE format('GRANT mds_tenant TO %I', current_user);
  GRANT USAGE ON SCHEMA public TO mds_tenant;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO mds_tenant;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO mds_tenant;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO mds_tenant;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO mds_tenant;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'mds_tenant role not created (%): row-level security stays inactive', SQLERRM;
END $$;
