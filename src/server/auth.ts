import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { verifyPassword } from "better-auth/crypto";
import { twoFactor } from "better-auth/plugins/two-factor";
import { eq } from "drizzle-orm";
import { PASSWORD_LENGTH } from "@/operations/password";
import { codeRequestsOf, passwordOf } from "@/operations/set-password";
import { maySignIn } from "@/operations/staff";
import type { StaffMember } from "@/operations/staff-member";
import { getAddress, deploymentAddresses } from "./address";
import type { Database } from "./db/database";
import * as schema from "./db/schema";
import { getDependencies } from "./dependencies";
import { requireEnv } from "./env";

async function isPasswordOf(db: Database, staffMemberId: string, password: string) {
  const [found] = await db
    .select({ hash: schema.account.password })
    .from(schema.account)
    .where(passwordOf(staffMemberId))
    // Waits for a change that is under way.
    .for("share");
  return found?.hash ? verifyPassword({ hash: found.hash, password }) : false;
}

/**
 * Checks a password again once its session exists, or the request for a code. Without that, whoever
 * signs in with the old password while it is being changed could get one just after the others were
 * ended. It is a plugin because it has to come after two-factor, which replaces the session.
 */
const checkPasswordAgain = (db: Database) =>
  ({
    id: "check-password-again",
    hooks: {
      after: [
        {
          matcher: ({ path }) => path === "/sign-in/email",
          handler: createAuthMiddleware(async ({ body, context }) => {
            if (context.returned instanceof APIError) return;
            const [person] = await db
              .select({ id: schema.staffMember.id })
              .from(schema.staffMember)
              .where(eq(schema.staffMember.email, body.email.toLowerCase()));
            if (!person || (await isPasswordOf(db, person.id, body.password))) return;
            const created = context.newSession?.session.id;
            if (created) await db.delete(schema.session).where(eq(schema.session.id, created));
            await db.delete(schema.verification).where(codeRequestsOf(person.id));
            throw new APIError("UNAUTHORIZED", { message: "The password was just changed." });
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;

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
    plugins: [
      // Only asks for codes. Turning that on and off are store operations. It would also let a
      // browser ask to be trusted and skip the code next time, so that trust ends at once.
      twoFactor({ trustDeviceMaxAge: 0 }),
      checkPasswordAgain(db),
    ],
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
