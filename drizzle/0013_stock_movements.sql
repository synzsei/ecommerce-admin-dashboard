CREATE TYPE "public"."movement_reason" AS ENUM('order', 'cancellation', 'restock', 'correction', 'damage');--> statement-breakpoint
CREATE TABLE "stock_movement" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "stock_movement_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"variant_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"reason" "movement_reason" NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"staff_member_id" text NOT NULL,
	CONSTRAINT "stock_movement_moves_something" CHECK ("stock_movement"."quantity" <> 0)
);
--> statement-breakpoint
ALTER TABLE "variant" ADD COLUMN "low_stock_threshold" integer;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_variant_id_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_staff_member_id_staff_member_id_fk" FOREIGN KEY ("staff_member_id") REFERENCES "public"."staff_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stock_movement_variant_id_id_index" ON "stock_movement" USING btree ("variant_id","id");