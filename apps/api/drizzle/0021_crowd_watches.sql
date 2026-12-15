CREATE TABLE "crowd_watches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"temple_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"notified_at" timestamp with time zone,
	CONSTRAINT "crowd_watches_window_ck" CHECK ("crowd_watches"."expires_at" > "crowd_watches"."created_at")
);
--> statement-breakpoint
ALTER TABLE "crowd_watches" ADD CONSTRAINT "crowd_watches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crowd_watches" ADD CONSTRAINT "crowd_watches_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "crowd_watches_open_uq" ON "crowd_watches" USING btree ("user_id","temple_id") WHERE "crowd_watches"."notified_at" is null;--> statement-breakpoint
CREATE INDEX "crowd_watches_temple_open_idx" ON "crowd_watches" USING btree ("temple_id","expires_at") WHERE "crowd_watches"."notified_at" is null;--> statement-breakpoint
-- Same temple isolation as every other temple table (ADR-043); devotees reach their own rows outside any
-- temple scope, so the policy allows them as it does for bookings.
ALTER TABLE crowd_watches ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE crowd_watches FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_scope ON crowd_watches
  USING (mds_scope_allows(temple_id)) WITH CHECK (mds_scope_allows(temple_id));
