import { once } from "node:events";
import { inject, test as base } from "vitest";
import { connectToDatabase } from "@/server/db/database";
import { createDatabase } from "./postgres";
import { createStandIns } from "./stand-ins";

async function createTestDependencies() {
  const database = await createDatabase({ template: inject("databaseTemplate") });
  const db = connectToDatabase(database.url);
  const pool = db.$client;
  const open = new Set<object>();
  pool.on("connect", (connection) => open.add(connection));
  pool.on("remove", (connection) => open.delete(connection));
  return {
    dependencies: { db, ...createStandIns() },
    async dispose() {
      await pool.end();
      // The pool does not wait until its connections are closed, and dropping the database under
      // one that is still open is an error.
      while (open.size > 0) await once(pool, "remove");
      await database.drop();
    },
  };
}

export type TestDependencies = Awaited<ReturnType<typeof createTestDependencies>>["dependencies"];

/** A test with its own empty, migrated database and fresh stand-ins, as `dependencies`. */
export const test = base.extend<{ dependencies: TestDependencies }>({
  // Playwright-style fixtures need a destructured first argument, even an empty one.
  dependencies: async ({}, provide) => {
    const { dependencies, dispose } = await createTestDependencies();
    await provide(dependencies);
    await dispose();
  },
});
