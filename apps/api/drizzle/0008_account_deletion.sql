-- M7 account deletion (DPDP right to erasure, ADR-033).
-- A deleted account keeps its users row only as an anonymous anchor for bookings that temples must
-- keep counting; the check makes it impossible to mark a row deleted while it still identifies someone.
ALTER TABLE "users" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_deleted_anonymous" CHECK ("users"."deleted_at" is null or ("users"."name" = '' and "users"."image" is null and "users"."email" like 'deleted-%@deleted.invalid'));
