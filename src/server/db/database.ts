import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import * as schema from "./schema";

export function connectToDatabase(url: string) {
  return drizzle({ connection: url, schema, casing: "snake_case" });
}

export type Database = ReturnType<typeof connectToDatabase>;

export async function applyMigrations(db: Database) {
  await migrate(db, { migrationsFolder: "drizzle" });
}
