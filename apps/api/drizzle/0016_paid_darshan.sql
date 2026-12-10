CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"temple_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"hold_id" uuid NOT NULL,
	"booking_id" uuid,
	"provider" text DEFAULT 'RAZORPAY' NOT NULL,
	"mode" text DEFAULT 'TEST' NOT NULL,
	"amount_paise" integer NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"provider_order_id" text NOT NULL,
	"provider_payment_id" text,
	"status" text DEFAULT 'CREATED' NOT NULL,
	"pending_attendees" jsonb,
	"failure_reason" text,
	"refund_reason" text,
	"provider_refund_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	"refund_requested_at" timestamp with time zone,
	"refunded_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_status_ck" CHECK ("payments"."status" in ('CREATED','PAID','FAILED','REFUND_PENDING','REFUNDED')),
	CONSTRAINT "payments_mode_ck" CHECK ("payments"."mode" in ('TEST','LIVE')),
	CONSTRAINT "payments_provider_ck" CHECK ("payments"."provider" = 'RAZORPAY'),
	CONSTRAINT "payments_amount_ck" CHECK ("payments"."amount_paise" > 0),
	CONSTRAINT "payments_currency_ck" CHECK ("payments"."currency" = 'INR'),
	CONSTRAINT "payments_paid_has_payment_ck" CHECK ("payments"."status" in ('CREATED','FAILED') or ("payments"."provider_payment_id" is not null and "payments"."paid_at" is not null)),
	CONSTRAINT "payments_refund_has_reason_ck" CHECK ("payments"."status" not in ('REFUND_PENDING','REFUNDED') or "payments"."refund_reason" is not null),
	CONSTRAINT "payments_refunded_at_ck" CHECK ("payments"."status" <> 'REFUNDED' or "payments"."refunded_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "amount_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "darshan_types" ADD COLUMN "price_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_temple_id_temples_id_fk" FOREIGN KEY ("temple_id") REFERENCES "public"."temples"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_hold_id_booking_holds_id_fk" FOREIGN KEY ("hold_id") REFERENCES "public"."booking_holds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payments_order_uq" ON "payments" USING btree ("provider_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_payment_uq" ON "payments" USING btree ("provider_payment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_booking_uq" ON "payments" USING btree ("booking_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_open_hold_uq" ON "payments" USING btree ("hold_id") WHERE "payments"."status" = 'CREATED';--> statement-breakpoint
CREATE INDEX "payments_user_idx" ON "payments" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_amount_ck" CHECK ("bookings"."amount_paise" >= 0);--> statement-breakpoint
ALTER TABLE "darshan_types" ADD CONSTRAINT "darshan_types_price_ck" CHECK ("darshan_types"."price_paise" between 0 and 10000000);--> statement-breakpoint
-- Hand-written (ADR-047): paid darshan only on demo temples until live payments for real temples are approved.
CREATE OR REPLACE FUNCTION mds_darshan_price_demo_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.price_paise > 0 AND (SELECT booking_mode FROM temples WHERE id = NEW.temple_id) <> 'DEMO' THEN
    RAISE EXCEPTION 'paid darshan is available on demo temples only for now'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'darshan_types_paid_demo_only';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER darshan_types_paid_demo_only BEFORE INSERT OR UPDATE OF price_paise ON darshan_types
  FOR EACH ROW EXECUTE FUNCTION mds_darshan_price_demo_only();--> statement-breakpoint
-- A booking made from a payment carries exactly the amount paid.
CREATE OR REPLACE FUNCTION mds_payment_booking_amount() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.booking_id IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.booking_id IS DISTINCT FROM NEW.booking_id)
     AND (SELECT amount_paise FROM bookings WHERE id = NEW.booking_id) <> NEW.amount_paise THEN
    RAISE EXCEPTION 'booking amount differs from the payment' USING ERRCODE = 'check_violation',
      CONSTRAINT = 'payments_booking_amount_matches';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER payments_booking_amount BEFORE INSERT OR UPDATE OF booking_id ON payments
  FOR EACH ROW EXECUTE FUNCTION mds_payment_booking_amount();--> statement-breakpoint
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE payments FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY tenant_scope ON payments
  USING (mds_scope_allows(temple_id)) WITH CHECK (mds_scope_allows(temple_id));--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mds_tenant') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON payments TO mds_tenant;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'grant to mds_tenant skipped (%)', SQLERRM;
END $$;
