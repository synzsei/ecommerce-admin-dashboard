-- IF NOT EXISTS and DROP CONSTRAINT are written by hand: the previews share a database, which has
-- these from an earlier version of this migration.
CREATE TABLE IF NOT EXISTS "two_factor" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_member_id" text NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"verified" boolean DEFAULT true NOT NULL,
	"failed_verification_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	CONSTRAINT "two_factor_staff_member_id_unique" UNIQUE("staff_member_id")
);
--> statement-breakpoint
ALTER TABLE "staff_member" ADD COLUMN IF NOT EXISTS "two_factor_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "two_factor" DROP CONSTRAINT IF EXISTS "two_factor_staff_member_id_staff_member_id_fk";--> statement-breakpoint
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_staff_member_id_staff_member_id_fk" FOREIGN KEY ("staff_member_id") REFERENCES "public"."staff_member"("id") ON DELETE cascade ON UPDATE no action;