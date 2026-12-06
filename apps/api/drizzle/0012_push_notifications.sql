-- R2 push notifications (ADR-041): phones that receive booking notifications (deleted with the account, and
-- when Expo reports the app uninstalled), and a once-only marker for darshan reminders.
CREATE TABLE "push_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"platform" text NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_devices_platform_ck" CHECK ("push_devices"."platform" in ('android','ios')),
	CONSTRAINT "push_devices_locale_ck" CHECK ("push_devices"."locale" in ('en','hi','ta')),
	CONSTRAINT "push_devices_token_ck" CHECK ("push_devices"."token" ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$')
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "reminder_queued_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "push_devices_token_uq" ON "push_devices" USING btree ("token");--> statement-breakpoint
CREATE INDEX "push_devices_user_idx" ON "push_devices" USING btree ("user_id");;--> statement-breakpoint
-- The reminder sweep looks only at confirmed bookings not yet reminded.
CREATE INDEX "bookings_reminder_due_idx" ON "bookings" USING btree ("slot_id") WHERE "status" = 'CONFIRMED' AND "reminder_queued_at" IS NULL;
