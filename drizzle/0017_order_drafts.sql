ALTER TABLE "order" ADD COLUMN "draft_id" text;--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_draftId_unique" UNIQUE("draft_id");