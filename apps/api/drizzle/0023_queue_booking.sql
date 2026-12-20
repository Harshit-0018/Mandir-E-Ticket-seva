ALTER TABLE "demo_queue" DROP CONSTRAINT "demo_queue_group";--> statement-breakpoint
ALTER TABLE "demo_queue" ADD COLUMN "booking_id" uuid;--> statement-breakpoint
ALTER TABLE "demo_queue" ADD CONSTRAINT "demo_queue_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "demo_queue" ADD CONSTRAINT "demo_queue_group" CHECK ("demo_queue"."pax" between 1 and 20 and "demo_queue"."number">0);