import { attachDatabasePool } from "@vercel/functions";
import { symmetricEncrypt } from "better-auth/crypto";
import type { Dependencies } from "@/operations/dependencies";
import { getAddress } from "./address";
import { connectToDatabase } from "./db/database";
import { sendEmail } from "./email";
import { requireEnv } from "./env";
import { removeImage, saveImage } from "./images";

function connect() {
  const db = connectToDatabase(requireEnv("DATABASE_URL"));
  // On Vercel, closes idle connections before the server is paused. Elsewhere it does nothing.
  attachDatabasePool(db.$client);
  // Neon closes connections when it goes to sleep. Without a listener that would end the process;
  // the pool replaces the connection by itself.
  db.$client.on("error", ({ message }) =>
    // Not the error itself: it carries the whole connection, settings included.
    console.error(`Lost an idle database connection: ${message}`),
  );
  return db;
}

let dependencies: Dependencies | undefined;

/** What operations run with outside of tests. Created on first use, so building needs no settings. */
export function getDependencies(): Dependencies {
  dependencies ??= {
    db: connect(),
    clock: { now: () => new Date() },
    email: { send: sendEmail },
    images: { save: saveImage, remove: removeImage },
    encrypt: (text) => symmetricEncrypt({ key: requireEnv("BETTER_AUTH_SECRET"), data: text }),
    addressOf: (path) => new URL(path, getAddress()).href,
  };
  return dependencies;
}
