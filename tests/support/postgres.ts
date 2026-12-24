import { randomBytes } from "node:crypto";
import { Client } from "pg";

/** The major version Neon runs. */
const POSTGRES_MAJOR = 18;

const serverUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";

async function onServer<Result>(work: (client: Client) => Promise<Result>) {
  const client = new Client({ connectionString: serverUrl });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

export async function assertPostgresVersion() {
  const version = await onServer(async (client) => {
    const { rows } = await client.query<{ server_version_num: string }>("SHOW server_version_num");
    return Math.floor(Number(rows[0]?.server_version_num) / 10_000);
  });
  if (version !== POSTGRES_MAJOR) {
    throw new Error(`Tests need Postgres ${POSTGRES_MAJOR}, as on Neon, but found ${version}.`);
  }
}

export function newDatabaseName() {
  return `dashboard_test_${randomBytes(8).toString("hex")}`;
}

export function databaseUrl(name: string) {
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  return url.href;
}

/** Creates a database, optionally as a copy of another. */
export async function createDatabase({ name = newDatabaseName(), template = "template1" } = {}) {
  await onServer((client) => client.query(`CREATE DATABASE ${name} TEMPLATE ${template}`));
  return {
    name,
    url: databaseUrl(name),
    drop: () => onServer((client) => client.query(`DROP DATABASE ${name} WITH (FORCE)`)),
  };
}
