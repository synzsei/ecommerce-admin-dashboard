import { applyMigrations } from "@/server/db/database";
import { getDependencies } from "@/server/dependencies";

const { db } = getDependencies();
try {
  await applyMigrations(db);
  console.log("The database is up to date.");
} finally {
  await db.$client.end();
}
