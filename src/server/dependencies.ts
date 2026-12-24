import type { Dependencies } from "@/operations/dependencies";
import { connectToDatabase } from "./db/database";
import { sendEmail } from "./email";
import { requireEnv } from "./env";

let dependencies: Dependencies | undefined;

/** What operations run with outside of tests. Created on first use, so building needs no settings. */
export function getDependencies(): Dependencies {
  dependencies ??= {
    db: connectToDatabase(requireEnv("DATABASE_URL")),
    clock: { now: () => new Date() },
    email: { send: sendEmail },
    // No operation stores images yet.
    images: {
      save: () => Promise.reject(new Error("Storing images is not available yet.")),
      remove: () => Promise.reject(new Error("Storing images is not available yet.")),
    },
    addressOf: (path) => new URL(path, requireEnv("BETTER_AUTH_URL")).href,
  };
  return dependencies;
}
