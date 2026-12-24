import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { PASSWORD_LENGTH } from "@/operations/password";
import { maySignIn } from "@/operations/staff";
import { getAddress, deploymentAddresses } from "./address";
import * as schema from "./db/schema";
import { getDependencies } from "./dependencies";
import { requireEnv } from "./env";

function createAuth() {
  return betterAuth({
    baseURL: getAddress(),
    trustedOrigins: deploymentAddresses,
    secret: requireEnv("BETTER_AUTH_SECRET"),
    database: drizzleAdapter(getDependencies().db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      // The setup script and Invitations are the only ways to become a Staff Member.
      disableSignUp: true,
      minPasswordLength: PASSWORD_LENGTH.min,
      maxPasswordLength: PASSWORD_LENGTH.max,
    },
    user: {
      modelName: "staffMember",
      additionalFields: {
        // input: false keeps the auth endpoints from ever setting it.
        role: { type: [...schema.role.enumValues], required: true, input: false },
        // Better Auth has no use for these, but refuses to start over required columns it does not know.
        themePreset: { type: "string", required: true, input: false, returned: false },
        cornerRadius: { type: "string", required: true, input: false, returned: false },
        deactivatedAt: { type: "date", required: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Comes after the password, so only whoever knows it learns that they are Deactivated.
          before: async ({ userId }) => {
            if (await maySignIn(getDependencies(), userId)) return;
            throw new APIError("FORBIDDEN", { code: "DEACTIVATED" });
          },
        },
      },
    },
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

/** Created on first use, so building needs no settings. */
export function getAuth() {
  auth ??= createAuth();
  return auth;
}
