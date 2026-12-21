CREATE TABLE "family_circle_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"circle" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"seat" smallint NOT NULL,
	"alias" text NOT NULL,
	"answer" text DEFAULT 'maybe' NOT NULL,
	"rest" boolean DEFAULT false NOT NULL,
	"signal" text DEFAULT 'none' NOT NULL,
	"at" timestamp with time zone,
	"suggestion" jsonb,
	"shared_ref" text,
	CONSTRAINT "family_circle_members_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "circle_seat_ck" CHECK ("family_circle_members"."seat" between 1 and 12),
	CONSTRAINT "circle_signal_ck" CHECK ("family_circle_members"."signal" in ('none','safe','arrived') and ("family_circle_members"."signal"='none')=("family_circle_members"."at" is null)),
	CONSTRAINT "circle_answer_ck" CHECK ("family_circle_members"."answer" in ('maybe','going','away'))
);
--> statement-breakpoint
CREATE TABLE "family_circles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" uuid NOT NULL,
	"version" uuid DEFAULT gen_random_uuid() NOT NULL,
	"plan" jsonb,
	"meeting" text DEFAULT 'none' NOT NULL,
	"invite" text,
	"expires" timestamp with time zone,
	CONSTRAINT "family_circles_invite_unique" UNIQUE("invite"),
	CONSTRAINT "circle_meeting_ck" CHECK ("family_circles"."meeting" in ('gate','desk','parking','none')),
	CONSTRAINT "circle_invite_ck" CHECK (("family_circles"."invite" is null)=("family_circles"."expires" is null))
);
--> statement-breakpoint
ALTER TABLE "family_circle_members" ADD CONSTRAINT "family_circle_members_circle_family_circles_id_fk" FOREIGN KEY ("circle") REFERENCES "public"."family_circles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_circle_members" ADD CONSTRAINT "family_circle_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_circle_members" ADD CONSTRAINT "family_circle_members_shared_ref_bookings_ref_fk" FOREIGN KEY ("shared_ref") REFERENCES "public"."bookings"("ref") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_circles" ADD CONSTRAINT "family_circles_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "circle_seat_uq" ON "family_circle_members" USING btree ("circle","seat");--> statement-breakpoint
CREATE UNIQUE INDEX "circle_alias_uq" ON "family_circle_members" USING btree ("circle",lower("alias"));