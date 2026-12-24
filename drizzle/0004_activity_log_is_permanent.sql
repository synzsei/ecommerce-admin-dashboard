-- Drizzle cannot generate this. It leaves out TRUNCATE, which is for emptying a whole database.
CREATE FUNCTION "refuse_to_change_activity"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION 'Entries of the Activity Log cannot be changed or deleted.';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "activity_is_permanent" BEFORE UPDATE OR DELETE ON "activity" FOR EACH ROW EXECUTE FUNCTION "refuse_to_change_activity"();
