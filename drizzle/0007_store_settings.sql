-- IF NOT EXISTS is written by hand: the previews share a database, which has these from an earlier
-- version of this migration.
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "logo" text;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "email" text;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "phone" text;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "address" text;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "currency" text DEFAULT 'USD' NOT NULL;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "time_zone" text DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "tax_rate" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "shipping_fee" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "low_stock_threshold" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "store" ADD COLUMN IF NOT EXISTS "sales_target" bigint DEFAULT 1000000 NOT NULL;