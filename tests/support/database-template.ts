import type { TestProject } from "vitest/node";
import { applyMigrations, connectToDatabase } from "@/server/db/database";
import { assertPostgresVersion, createDatabase } from "./postgres";

declare module "vitest" {
  interface ProvidedContext {
    databaseTemplate: string;
  }
}

/** Migrates one database for the run. Each test then starts from its own copy. */
export default async function setup(project: TestProject) {
  await assertPostgresVersion();
  const template = await createDatabase();
  const db = connectToDatabase(template.url);
  await applyMigrations(db);
  await db.$client.end();
  project.provide("databaseTemplate", template.name);
  return async () => {
    await template.drop();
  };
}
