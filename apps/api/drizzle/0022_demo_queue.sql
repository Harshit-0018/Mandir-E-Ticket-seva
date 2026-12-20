CREATE TABLE "demo_queue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"user_id" uuid,
	"day" text NOT NULL,
	"number" integer NOT NULL,
	"pax" smallint NOT NULL,
	"joined_at" timestamp with time zone NOT NULL,
	"called_at" timestamp with time zone,
	"served_at" timestamp with time zone,
	"left_at" timestamp with time zone,
	CONSTRAINT "demo_queue_group" CHECK ("demo_queue"."pax" between 1 and 10 and "demo_queue"."number">0),
	CONSTRAINT "demo_queue_transition" CHECK (("demo_queue"."called_at" is null or "demo_queue"."called_at">="demo_queue"."joined_at") and ("demo_queue"."served_at" is null or ("demo_queue"."left_at" is null and "demo_queue"."called_at" is not null and "demo_queue"."served_at">="demo_queue"."called_at" and "demo_queue"."served_at"<"demo_queue"."called_at"+interval '10 minutes')))
);
--> statement-breakpoint
ALTER TABLE "demo_queue" ADD CONSTRAINT "demo_queue_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_queue" ADD CONSTRAINT "demo_queue_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "demo_queue_order" ON "demo_queue" USING btree ("temple_id","day","number");--> statement-breakpoint
CREATE UNIQUE INDEX "demo_queue_active" ON "demo_queue" USING btree ("temple_id","day","user_id") WHERE "demo_queue"."served_at" is null and "demo_queue"."left_at" is null;
--> statement-breakpoint
ALTER TABLE demo_queue ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE demo_queue FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_scope ON demo_queue USING (mds_scope_allows(temple_id)) WITH CHECK (mds_scope_allows(temple_id));
--> statement-breakpoint
CREATE FUNCTION demo_queue_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM temples WHERE id=NEW.temple_id AND booking_mode='DEMO' AND status='ACTIVE' FOR SHARE)
 THEN RAISE EXCEPTION 'Only active demo temples have a simulated queue'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER demo_queue_only BEFORE INSERT OR UPDATE OF temple_id,called_at,served_at ON demo_queue
 FOR EACH ROW EXECUTE FUNCTION demo_queue_guard();
