"use server";

import { attempt } from "@/app/attempt";
import { acceptInvitation } from "@/operations/invitations";
import { getDependencies } from "@/server/dependencies";

/** For whoever holds the link, so without an acting Staff Member. */
export async function accept(input: { token: string; name: string; password: string }) {
  return attempt(() => acceptInvitation(getDependencies(), input));
}
