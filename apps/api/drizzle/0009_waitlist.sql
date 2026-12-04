-- R2 waitlist (ADR-035). Reviewed by hand: one open entry per user and slot, offers always carry their hold,
-- closed rows always carry closed_at. Capacity is still counted only in slot_inventory (offers are holds).
CREATE TABLE "waitlist_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"darshan_type_id" uuid NOT NULL,
	"slot_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"pax" smallint NOT NULL,
	"status" text DEFAULT 'WAITING' NOT NULL,
	"hold_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"offered_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	CONSTRAINT "waitlist_entries_status_ck" CHECK ("waitlist_entries"."status" in ('WAITING','OFFERED','BOOKED','EXPIRED','CANCELLED')),
	CONSTRAINT "waitlist_entries_pax_ck" CHECK ("waitlist_entries"."pax" between 1 and 20),
	CONSTRAINT "waitlist_entries_offer_ck" CHECK (("waitlist_entries"."status" in ('OFFERED','BOOKED')) <= ("waitlist_entries"."hold_id" is not null and "waitlist_entries"."offered_at" is not null)),
	CONSTRAINT "waitlist_entries_closed_ck" CHECK (("waitlist_entries"."status" in ('BOOKED','EXPIRED','CANCELLED')) = ("waitlist_entries"."closed_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_darshan_type_id_darshan_types_id_fk" FOREIGN KEY ("darshan_type_id") REFERENCES "public"."darshan_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_slot_id_slots_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."slots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_hold_id_booking_holds_id_fk" FOREIGN KEY ("hold_id") REFERENCES "public"."booking_holds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "waitlist_entries_open_uq" ON "waitlist_entries" USING btree ("user_id","slot_id") WHERE "waitlist_entries"."status" in ('WAITING','OFFERED');--> statement-breakpoint
CREATE UNIQUE INDEX "waitlist_entries_hold_uq" ON "waitlist_entries" USING btree ("hold_id");--> statement-breakpoint
CREATE INDEX "waitlist_entries_queue_idx" ON "waitlist_entries" USING btree ("slot_id","created_at") WHERE "waitlist_entries"."status" = 'WAITING';--> statement-breakpoint
CREATE INDEX "waitlist_entries_user_idx" ON "waitlist_entries" USING btree ("user_id","created_at");