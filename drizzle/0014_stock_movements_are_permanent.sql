-- Drizzle cannot generate this. It leaves out TRUNCATE, which is for emptying a whole database.
-- A Variant that was never ordered can be deleted, and takes its movements along: by then it is gone.
CREATE FUNCTION "refuse_to_change_stock_movement"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT FROM "variant" WHERE "id" = OLD."variant_id") THEN
		RETURN OLD;
	END IF;
	RAISE EXCEPTION 'Stock Movements cannot be changed or deleted.';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "stock_movement_is_permanent" BEFORE UPDATE OR DELETE ON "stock_movement" FOR EACH ROW EXECUTE FUNCTION "refuse_to_change_stock_movement"();
