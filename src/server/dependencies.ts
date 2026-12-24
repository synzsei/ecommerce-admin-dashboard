import type { Dependencies } from "@/operations/dependencies";
import { connectToDatabase } from "./db/database";
import { requireEnv } from "./env";

let dependencies: Dependencies | undefined;

/** What operations run with outside of tests. Created on first use, so building needs no settings. */
export function getDependencies() {
  dependencies ??= {
    db: connectToDatabase(requireEnv("DATABASE_URL")),
    clock: { now: () => new Date() },
    // No operation sends email or stores images yet.
    email: {
      send: () => Promise.reject(new Error("Sending email is not available yet.")),
    },
    images: {
      save: () => Promise.reject(new Error("Storing images is not available yet.")),
      remove: () => Promise.reject(new Error("Storing images is not available yet.")),
    },
  };
  return dependencies;
}
