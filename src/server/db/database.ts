import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import * as schema from "./schema";

export function connectToDatabase(url: string) {
  return drizzle({ connection: url, schema, casing: "snake_case" });
}

export type Database = ReturnType<typeof connectToDatabase>;

/** A change to several tables that is saved as a whole or not at all. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function applyMigrations(db: Database) {
  await migrate(db, { migrationsFolder: "drizzle" });
}
