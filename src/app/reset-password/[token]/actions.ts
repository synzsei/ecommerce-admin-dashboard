"use server";

import { attempt } from "@/app/attempt";
import { resetPassword } from "@/operations/password-reset";
import { getDependencies } from "@/server/dependencies";

/** For whoever holds the link, so without an acting Staff Member. */
export async function reset(input: { token: string; password: string }) {
  return attempt(() => resetPassword(getDependencies(), input));
}
