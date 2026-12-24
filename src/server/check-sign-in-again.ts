import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { verifyPassword } from "better-auth/crypto";
import { eq, type SQL } from "drizzle-orm";
import { codeRequestsOf, passwordOf } from "@/operations/set-password";
import type { Database } from "./db/database";
import { account, session, staffMember, verification } from "./db/schema";

const isCodePath = (path?: string) => Boolean(path?.startsWith("/two-factor/verify-"));

async function readPassword(db: Database, staffMemberId: string) {
  const [found] = await db
    .select({ hash: account.password })
    .from(account)
    .where(passwordOf(staffMemberId));
  return found?.hash;
}

/** What decides how someone signs in. Waits for any change to it that is under way. */
async function readSettled(db: Database, isThem: SQL) {
  const [person] = await db
    .select({ id: staffMember.id, needsCode: staffMember.twoFactorEnabled })
    .from(staffMember)
    .where(isThem)
    .for("share");
  return person && { ...person, hash: await readPassword(db, person.id) };
}

/**
 * Checks each step of signing in again once it is done, and undoes it if the password was changed or
 * two-factor turned on in the meantime. Such a change ends what it finds, but Better Auth could
 * otherwise still create a session, or a request for a code, right after.
 * It is a plugin because it has to come after two-factor, which replaces the session by a request.
 */
export function checkSignInAgain(db: Database): BetterAuthPlugin {
  /** The password as it was when a code was accepted, by what Better Auth knows of the request. */
  const passwordBefore = new WeakMap<object, string>();

  async function isStillRight(
    person: NonNullable<Awaited<ReturnType<typeof readSettled>>>,
    request: { path?: string; body: { password: string }; context: object },
    hasSession: boolean,
  ) {
    if (isCodePath(request.path)) return person.hash === passwordBefore.get(request.context);
    if (hasSession && person.needsCode) return false;
    return person.hash
      ? verifyPassword({ hash: person.hash, password: request.body.password })
      : false;
  }

  return {
    id: "check-sign-in-again",
    init: () => ({
      options: {
        databaseHooks: {
          verification: {
            delete: {
              // A right code uses up the request for it, whose value is the Staff Member's id. A
              // change of password from here on is noticed below, and an earlier one has removed
              // the request.
              before: async ({ value }, request) => {
                if (!request || !isCodePath(request.path)) return;
                const hash = await readPassword(db, value);
                if (hash) passwordBefore.set(request.context, hash);
              },
            },
          },
        },
      },
    }),
    hooks: {
      after: [
        {
          matcher: ({ path }) => path === "/sign-in/email" || isCodePath(path),
          handler: createAuthMiddleware(async (request) => {
            const { returned, newSession } = request.context;
            if (returned instanceof APIError) return;
            // Without a new session, a code was asked for, or entered by someone already signed in.
            if (!newSession && isCodePath(request.path)) return;
            const person = await readSettled(
              db,
              newSession
                ? eq(staffMember.id, newSession.user.id)
                : eq(staffMember.email, request.body.email.toLowerCase()),
            );
            if (!person || (await isStillRight(person, request, Boolean(newSession)))) return;

            if (newSession) await db.delete(session).where(eq(session.id, newSession.session.id));
            await db.delete(verification).where(codeRequestsOf(person.id));
            throw new APIError("CONFLICT", { message: "How you sign in was just changed." });
          }),
        },
      ],
    },
  };
}
