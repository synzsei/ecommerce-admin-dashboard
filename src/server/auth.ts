import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { verifyPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { PASSWORD_LENGTH } from "@/operations/password";
import { passwordOf } from "@/operations/set-password";
import { maySignIn } from "@/operations/staff";
import type { StaffMember } from "@/operations/staff-member";
import { getAddress, deploymentAddresses } from "./address";
import type { Database } from "./db/database";
import * as schema from "./db/schema";
import { getDependencies } from "./dependencies";
import { requireEnv } from "./env";

/**
 * Checks a password again once its session exists. Without that, whoever signs in with the old
 * password while it is being changed could get a session just after the others were ended.
 */
async function isPasswordOf(db: Database, staffMemberId: string, password: string) {
  const [found] = await db
    .select({ hash: schema.account.password })
    .from(schema.account)
    .where(passwordOf(staffMemberId))
    // Waits for a change that is under way.
    .for("share");
  return found?.hash ? verifyPassword({ hash: found.hash, password }) : false;
}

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
    hooks: {
      after: createAuthMiddleware(async ({ path, body, context }) => {
        if (path !== "/sign-in/email" || !context.newSession) return;
        const { session, user } = context.newSession;
        if (await isPasswordOf(db, user.id, body.password)) return;
        await db.delete(schema.session).where(eq(schema.session.id, session.id));
        throw new APIError("UNAUTHORIZED", { message: "The password was just changed." });
      }),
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
        deactivatedAt: { type: "date", required: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Comes after the password, so only whoever knows it learns that they are Deactivated.
          before: async ({ userId }) => {
            if (await maySignIn({ db }, userId)) return;
            throw new APIError("FORBIDDEN", { code: "DEACTIVATED" });
          },
        },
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
  // Deactivating ends every session, but someone may have been signing in at that very moment.
  if (!found || found.user.deactivatedAt) return null;
  const { id, name, email, role, image = null } = found.user;
  return { actor: { id, name, email, role, image }, sessionId: found.session.id };
}
