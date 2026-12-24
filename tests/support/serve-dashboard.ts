/*
 * Serves the built dashboard for the browser tests, on a database of its own that is
 * prepared by the real setup script and dropped when the tests are done, as is its image folder.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { owner, latecomer } from "./people";
import { assertPostgresVersion, createDatabase } from "./postgres";
import { testSecret } from "./secret";

await assertPostgresVersion();
const database = await createDatabase({ name: process.env.DASHBOARD_DATABASE });
const imageFolder = await mkdtemp(join(tmpdir(), "dashboard-images-"));
const env = {
  ...process.env,
  DATABASE_URL: database.url,
  BETTER_AUTH_SECRET: testSecret,
  EMAIL_DELIVERY: "log",
  IMAGE_STORAGE: "folder",
  IMAGE_FOLDER: imageFolder,
};

function run(command: string, args: string[], extraEnv: Record<string, string> = {}) {
  return spawn(command, args, { env: { ...env, ...extraEnv }, stdio: "inherit" });
}

async function setUpStore(storeName: string, person: typeof owner) {
  const script = run("node_modules/.bin/tsx", ["scripts/set-up-store.ts"], {
    STORE_NAME: storeName,
    OWNER_NAME: person.name,
    OWNER_EMAIL: person.email,
    OWNER_PASSWORD: person.password,
  });
  const [code] = await once(script, "exit");
  if (code !== 0) throw new Error(`The setup script failed with code ${code}.`);
}

try {
  await setUpStore("Fernway", owner);
  await setUpStore("Not Fernway", latecomer);

  const server = run("node_modules/.bin/next", ["start"]);
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, () => server.kill(signal));
  }
  await once(server, "exit");
} finally {
  await database.drop();
  await rm(imageFolder, { recursive: true });
}
