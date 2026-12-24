import { cancel, group, intro, outro, password, text } from "@clack/prompts";
import { z } from "zod";
import type { Dependencies } from "@/operations/dependencies";
import { isStoreSetUp, setUpStore } from "@/operations/set-up-store";
import { applyMigrations } from "@/server/db/database";
import { getDependencies } from "@/server/dependencies";

/** Asks for each answer, unless it was given as an environment variable. */
async function readAnswers() {
  const { STORE_NAME, OWNER_NAME, OWNER_EMAIL, OWNER_PASSWORD } = process.env;
  return group(
    {
      storeName: async () => STORE_NAME ?? text({ message: "What is the Store called?" }),
      name: async () => OWNER_NAME ?? text({ message: "Your name, as its first Owner" }),
      email: async () => OWNER_EMAIL ?? text({ message: "Your email address" }),
      password: async () => OWNER_PASSWORD ?? password({ message: "Choose a password" }),
    },
    {
      onCancel() {
        cancel("Nothing was set up.");
        process.exit(1);
      },
    },
  );
}

async function run(dependencies: Dependencies) {
  const alreadySetUp = "The Store was already set up, so nothing was changed.";
  await applyMigrations(dependencies.db);
  if (await isStoreSetUp(dependencies)) return alreadySetUp;

  const { storeName, ...owner } = await readAnswers();
  const result = await setUpStore(dependencies, { storeName, owner });
  if (!result.created) return alreadySetUp;
  return `Done. ${result.owner.name} can now sign in with ${result.owner.email}.`;
}

const dependencies = getDependencies();
try {
  intro("Set up the Store");
  outro(await run(dependencies));
} catch (error) {
  if (!(error instanceof z.ZodError)) throw error;
  cancel(`Nothing was set up.\n${z.prettifyError(error)}`);
  process.exitCode = 1;
} finally {
  await dependencies.db.$client.end();
}
