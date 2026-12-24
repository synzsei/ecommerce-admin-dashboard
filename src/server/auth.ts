import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { PASSWORD_LENGTH } from "@/operations/password";
import type { StaffMember } from "@/operations/staff-member";
import { getAddress, deploymentAddresses } from "./address";
import type { Database } from "./db/database";
import * as schema from "./db/schema";
import { getDependencies } from "./dependencies";
import { requireEnv } from "./env";

type AuthSettings = { baseURL: string; trustedOrigins?: string[]; secret: string };

/** For tests, which bring their own database. Everything else calls getAuth. */
export function createAuth(db: Database, settings: AuthSettings) {
  return betterAuth({
    ...settings,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      // The setup script and Invitations are the only ways to become a Staff Member.
      disableSignUp: true,
      minPasswordLength: PASSWORD_LENGTH.min,
      maxPasswordLength: PASSWORD_LENGTH.max,
    },
    // Records when a session was last used, though not again within these seconds.
    session: { updateAge: 5 * 60 },
    user: {
      modelName: "staffMember",
      additionalFields: {
        // input: false keeps the auth endpoints from ever setting it.
        role: { type: [...schema.role.enumValues], required: true, input: false },
        // Better Auth has no use for these, but refuses to start over required columns it does not know.
        themePreset: { type: "string", required: true, input: false, returned: false },
        cornerRadius: { type: "string", required: true, input: false, returned: false },
      },
    },
  });
}

type Auth = ReturnType<typeof createAuth>;

let auth: Auth | undefined;

/** Created on first use, so building needs no settings. */
export function getAuth() {
  auth ??= createAuth(getDependencies().db, {
    baseURL: getAddress(),
    trustedOrigins: deploymentAddresses,
    secret: requireEnv("BETTER_AUTH_SECRET"),
  });
  return auth;
}

/** Who sent these headers, and the session they are signed in with. */
export type SignedIn = { actor: StaffMember; sessionId: string };

export async function findSignedIn(auth: Auth, headers: Headers): Promise<SignedIn | null> {
  const found = await auth.api.getSession({ headers });
  if (!found) return null;
  const { id, name, email, role, image = null } = found.user;
  return { actor: { id, name, email, role, image }, sessionId: found.session.id };
}
