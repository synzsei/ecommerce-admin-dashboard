"use server";

import { after } from "next/server";
import { requestPasswordReset } from "@/operations/password-reset";
import { getDependencies } from "@/server/dependencies";

/**
 * For anyone at all, so it answers before it looks the address up. That way neither the answer nor
 * how long it took says whether the address belongs to a Staff Member.
 */
export async function requestReset(email: string) {
  after(async () => {
    try {
      await requestPasswordReset(getDependencies(), email);
    } catch (error) {
      console.error("A password reset could not be sent.", error);
    }
  });
  return {};
}
