CREATE TYPE "public"."fulfillment_status" AS ENUM('unfulfilled', 'shipped', 'delivered');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('unpaid', 'paid', 'partially-refunded', 'refunded');--> statement-breakpoint
CREATE TABLE "order" (
	"number" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "order_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1001 CACHE 1),
	"customer_id" text NOT NULL,
	"placed_at" timestamp with time zone NOT NULL,
	"staff_member_id" text NOT NULL,
	"address" text,
	"payment_status" "payment_status" DEFAULT 'unpaid' NOT NULL,
	"fulfillment_status" "fulfillment_status" DEFAULT 'unfulfilled' NOT NULL,
	"tax_rate" integer NOT NULL,
	"tax" bigint NOT NULL,
	"shipping_fee" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "order_line" ADD COLUMN "order_number" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "order_line" ADD COLUMN "position" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "order_line" ADD COLUMN "name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "order_line" ADD COLUMN "sku" text NOT NULL;--> statement-breakpoint
ALTER TABLE "order_line" ADD COLUMN "price" bigint NOT NULL;--> statement-breakpoint
ALTER TABLE "order_line" ADD COLUMN "quantity" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD COLUMN "order_number" integer;--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_customer_id_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_staff_member_id_staff_member_id_fk" FOREIGN KEY ("staff_member_id") REFERENCES "public"."staff_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_customer_id_index" ON "order" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "order_placed_at_index" ON "order" USING btree ("placed_at");--> statement-breakpoint
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_order_number_order_number_fk" FOREIGN KEY ("order_number") REFERENCES "public"."order"("number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_order_number_order_number_fk" FOREIGN KEY ("order_number") REFERENCES "public"."order"("number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_one_per_variant" UNIQUE("order_number","variant_id");--> statement-breakpoint
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_orders_something" CHECK ("order_line"."quantity" > 0);--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_has_its_order" CHECK (("stock_movement"."reason" in ('order', 'cancellation')) = ("stock_movement"."order_number" is not null));