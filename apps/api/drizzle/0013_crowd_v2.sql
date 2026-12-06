-- R3 crowd intelligence v2 (ADR-042): hourly forecasts from the Python forecaster (ADR-018), model monitoring,
-- crowd alerts on the four-colour vigilance scale, and authorised counter devices.
CREATE TABLE "counter_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"gate_id" uuid,
	"name" text NOT NULL,
	"key_hash" text NOT NULL,
	"key_prefix" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	CONSTRAINT "counter_keys_hash_ck" CHECK ("counter_keys"."key_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "crowd_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"gate_id" uuid,
	"kind" text NOT NULL,
	"vigilance" text NOT NULL,
	"data_class" text NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"acknowledged_at" timestamp with time zone,
	"acknowledged_by" uuid,
	"notified_at" timestamp with time zone,
	CONSTRAINT "crowd_alerts_kind_ck" CHECK ("crowd_alerts"."kind" in ('CROWD_RISING','CROWD_EASING','FESTIVAL_PEAK','FORECAST_PEAK')),
	CONSTRAINT "crowd_alerts_vigilance_ck" CHECK ("crowd_alerts"."vigilance" in ('GREEN','YELLOW','ORANGE','RED')),
	CONSTRAINT "crowd_alerts_class_ck" CHECK ("crowd_alerts"."data_class" in ('OBSERVED','ESTIMATED','HISTORICAL','FORECAST','SIMULATED')),
	CONSTRAINT "crowd_alerts_window_ck" CHECK ("crowd_alerts"."ends_at" is null or "crowd_alerts"."ends_at" > "crowd_alerts"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "crowd_forecasts" (
	"temple_id" uuid NOT NULL,
	"local_date" text NOT NULL,
	"hour" smallint NOT NULL,
	"p50" double precision NOT NULL,
	"lo" double precision NOT NULL,
	"hi" double precision NOT NULL,
	"festival_key" text,
	"festival_factor" double precision DEFAULT 1 NOT NULL,
	"data_class" text NOT NULL,
	"source_ids" uuid[] NOT NULL,
	"model_version" text NOT NULL,
	"run_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crowd_forecasts_temple_id_local_date_hour_pk" PRIMARY KEY("temple_id","local_date","hour"),
	CONSTRAINT "crowd_forecasts_hour_ck" CHECK ("crowd_forecasts"."hour" between 0 and 23),
	CONSTRAINT "crowd_forecasts_date_ck" CHECK ("crowd_forecasts"."local_date" ~ '^\d{4}-\d{2}-\d{2}$'),
	CONSTRAINT "crowd_forecasts_range_ck" CHECK ("crowd_forecasts"."lo" >= 0 and "crowd_forecasts"."lo" <= "crowd_forecasts"."p50" and "crowd_forecasts"."p50" <= "crowd_forecasts"."hi"),
	CONSTRAINT "crowd_forecasts_class_ck" CHECK ("crowd_forecasts"."data_class" in ('FORECAST','SIMULATED')),
	CONSTRAINT "crowd_forecasts_sources_ck" CHECK (cardinality("crowd_forecasts"."source_ids") > 0),
	CONSTRAINT "crowd_forecasts_factor_ck" CHECK ("crowd_forecasts"."festival_factor" between 0.5 and 5)
);
--> statement-breakpoint
CREATE TABLE "crowd_model_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"model_version" text NOT NULL,
	"status" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone NOT NULL,
	"training_weeks" integer DEFAULT 0 NOT NULL,
	"training_points" integer DEFAULT 0 NOT NULL,
	"festival_days_seen" integer DEFAULT 0 NOT NULL,
	"horizon_days" integer DEFAULT 0 NOT NULL,
	"mae_minutes" double precision,
	"interval_coverage" double precision,
	"bias" double precision,
	"data_class" text,
	"note" text,
	CONSTRAINT "crowd_model_runs_status_ck" CHECK ("crowd_model_runs"."status" in ('OK','SKIPPED','FAILED')),
	CONSTRAINT "crowd_model_runs_class_ck" CHECK ("crowd_model_runs"."data_class" is null or "crowd_model_runs"."data_class" in ('FORECAST','SIMULATED')),
	CONSTRAINT "crowd_model_runs_coverage_ck" CHECK ("crowd_model_runs"."interval_coverage" is null or "crowd_model_runs"."interval_coverage" between 0 and 1)
);
--> statement-breakpoint
ALTER TABLE "counter_keys" ADD CONSTRAINT "counter_keys_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counter_keys" ADD CONSTRAINT "counter_keys_gate_id_temple_gates_id_fk" FOREIGN KEY ("gate_id") REFERENCES "public"."temple_gates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counter_keys" ADD CONSTRAINT "counter_keys_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counter_keys" ADD CONSTRAINT "counter_keys_revoked_by_users_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crowd_alerts" ADD CONSTRAINT "crowd_alerts_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crowd_alerts" ADD CONSTRAINT "crowd_alerts_gate_id_temple_gates_id_fk" FOREIGN KEY ("gate_id") REFERENCES "public"."temple_gates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crowd_alerts" ADD CONSTRAINT "crowd_alerts_acknowledged_by_users_id_fk" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crowd_forecasts" ADD CONSTRAINT "crowd_forecasts_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crowd_model_runs" ADD CONSTRAINT "crowd_model_runs_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "counter_keys_hash_uq" ON "counter_keys" USING btree ("key_hash");--> statement-breakpoint
CREATE INDEX "counter_keys_temple_idx" ON "counter_keys" USING btree ("temple_id");--> statement-breakpoint
CREATE INDEX "crowd_alerts_temple_idx" ON "crowd_alerts" USING btree ("temple_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "crowd_alerts_open_uq" ON "crowd_alerts" USING btree ("temple_id",coalesce("gate_id", '00000000-0000-0000-0000-000000000000'::uuid),"kind","subject") WHERE "crowd_alerts"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX "crowd_model_runs_temple_idx" ON "crowd_model_runs" USING btree ("temple_id","finished_at" DESC NULLS LAST);;--> statement-breakpoint
-- Provenance (ADR-017): a forecast built from any simulated source is SIMULATED, and only then.
CREATE FUNCTION crowd_forecasts_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.data_class = 'SIMULATED') <> crowd_sources_simulated(NEW.temple_id, NEW.source_ids) THEN
    RAISE EXCEPTION 'forecasts must be SIMULATED exactly when a source is simulated' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER crowd_forecasts_guard BEFORE INSERT OR UPDATE ON crowd_forecasts
  FOR EACH ROW EXECUTE FUNCTION crowd_forecasts_guard();
--> statement-breakpoint
-- A temple that has a simulator (DEMO) can only carry SIMULATED live alerts; a real temple never does.
CREATE FUNCTION crowd_alerts_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  sim boolean;
BEGIN
  IF NEW.kind IN ('CROWD_RISING', 'CROWD_EASING', 'FORECAST_PEAK') THEN
    SELECT EXISTS (SELECT 1 FROM data_sources WHERE temple_id = NEW.temple_id AND is_simulated) INTO sim;
    IF sim <> (NEW.data_class = 'SIMULATED') THEN
      RAISE EXCEPTION 'crowd alerts of a temple with simulated data must be SIMULATED, and only those'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER crowd_alerts_guard BEFORE INSERT OR UPDATE ON crowd_alerts
  FOR EACH ROW EXECUTE FUNCTION crowd_alerts_guard();
