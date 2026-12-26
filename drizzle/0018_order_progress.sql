ALTER TABLE "order" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN "carrier" text;--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN "tracking_number" text;--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN "notes" text;--> statement-breakpoint
CREATE INDEX "activity_order_number_index" ON "activity" USING btree (("what" ->> 'number'));--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_has_its_day_of_payment" CHECK (("order"."payment_status" = 'unpaid') = ("order"."paid_at" is null));