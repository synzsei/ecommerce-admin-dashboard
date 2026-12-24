CREATE TYPE "public"."corner_radius" AS ENUM('square', 'subtle', 'medium', 'large', 'extra-round');--> statement-breakpoint
CREATE TYPE "public"."mode" AS ENUM('light', 'dark', 'device');--> statement-breakpoint
CREATE TYPE "public"."theme_preset" AS ENUM('lime', 'ocean', 'violet', 'tangerine', 'rose', 'amber', 'mono');--> statement-breakpoint
-- The default is only for Staff Members who are already there; new ones take the Store's.
ALTER TABLE "staff_member" ADD COLUMN "theme_preset" "theme_preset" DEFAULT 'lime' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_member" ALTER COLUMN "theme_preset" DROP DEFAULT;--> statement-breakpoint
-- The default is only for Staff Members who are already there; new ones take the Store's.
ALTER TABLE "staff_member" ADD COLUMN "corner_radius" "corner_radius" DEFAULT 'extra-round' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_member" ALTER COLUMN "corner_radius" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "staff_member" ADD COLUMN "mode" "mode" DEFAULT 'device' NOT NULL;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN "default_theme_preset" "theme_preset" DEFAULT 'lime' NOT NULL;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN "default_corner_radius" "corner_radius" DEFAULT 'extra-round' NOT NULL;