DROP INDEX "demo_queue_active";--> statement-breakpoint
CREATE UNIQUE INDEX "demo_queue_active" ON "demo_queue" USING btree ("booking_id") WHERE "demo_queue"."left_at" is null;
--> statement-breakpoint
-- Legacy tokens have no ticket. Preserve their history but never call them.
CREATE FUNCTION demo_queue_booking_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM bookings b JOIN slots s ON s.id=b.slot_id
   WHERE b.id=NEW.booking_id AND b.temple_id=NEW.temple_id AND b.user_id=NEW.user_id
     AND b.status='CONFIRMED' AND b.admitted=0 AND b.pax=NEW.pax
     AND b.local_date=NEW.day AND s.status='OPEN'
     AND s.ends_at>COALESCE(NEW.served_at,NEW.called_at,NEW.joined_at)
     AND (NEW.joined_at AT TIME ZONE 'Asia/Kolkata')::date=NEW.day::date
   FOR SHARE OF b,s
 ) THEN RAISE EXCEPTION 'A confirmed demo booking is required'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER demo_queue_ticket BEFORE INSERT OR UPDATE OF temple_id,day,pax,called_at,served_at ON demo_queue
 FOR EACH ROW EXECUTE FUNCTION demo_queue_booking_guard();
--> statement-breakpoint
CREATE TRIGGER demo_queue_link BEFORE UPDATE OF booking_id,user_id ON demo_queue
 FOR EACH ROW WHEN (NEW.booking_id IS NOT NULL OR NEW.user_id IS NOT NULL)
 EXECUTE FUNCTION demo_queue_booking_guard();
