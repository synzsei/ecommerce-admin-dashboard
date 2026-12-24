import { inject, test as base } from "vitest";
import { connectToDatabase } from "@/server/db/database";
import { createDatabase } from "./postgres";
import { createClock, createImageStorage, createInbox } from "./stand-ins";

async function createTestDependencies() {
  const database = await createDatabase({ template: inject("databaseTemplate") });
  const db = connectToDatabase(database.url);
  return {
    dependencies: {
      db,
      clock: createClock(),
      email: createInbox(),
      images: createImageStorage(),
    },
    async dispose() {
      await db.$client.end();
      await database.drop();
    },
  };
}

type TestDependencies = Awaited<ReturnType<typeof createTestDependencies>>["dependencies"];

/** A test with its own empty, migrated database and fresh stand-ins, as `dependencies`. */
export const test = base.extend<{ dependencies: TestDependencies }>({
  // Playwright-style fixtures need a destructured first argument, even an empty one.
  dependencies: async ({}, provide) => {
    const { dependencies, dispose } = await createTestDependencies();
    await provide(dependencies);
    await dispose();
  },
});
