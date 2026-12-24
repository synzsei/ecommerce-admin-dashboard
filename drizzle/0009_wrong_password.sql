-- IF NOT EXISTS and DROP CONSTRAINT are written by hand: the previews share a database, which has
-- these from an earlier version of this migration.
CREATE TABLE IF NOT EXISTS "wrong_password" (
	"staff_member_id" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"last_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wrong_password" DROP CONSTRAINT IF EXISTS "wrong_password_staff_member_id_staff_member_id_fk";--> statement-breakpoint
ALTER TABLE "wrong_password" ADD CONSTRAINT "wrong_password_staff_member_id_staff_member_id_fk" FOREIGN KEY ("staff_member_id") REFERENCES "public"."staff_member"("id") ON DELETE cascade ON UPDATE no action;