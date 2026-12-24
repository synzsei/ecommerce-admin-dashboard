import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, ne } from "drizzle-orm";
import type { Dependencies } from "./dependencies";
import { RefusedError } from "./refused-error";
import type { Transaction } from "@/server/db/database";
import { account, passwordReset, session, staffMember, verification } from "@/server/db/schema";

/**
 * Makes other changes to this Staff Member's password, and new reset links, wait until the
 * transaction is over. Comes before anything else that such a transaction reads or changes.
 */
export async function lockPassword(tx: Transaction, staffMemberId: string) {
  await tx
    .select({ id: staffMember.id })
    .from(staffMember)
    .where(eq(staffMember.id, staffMemberId))
    // Not "update", which signing in would have to wait for as well.
    .for("no key update");
}

/** Refuses to go on unless this is the Staff Member's password. Comes after lockPassword. */
export async function requirePassword(tx: Transaction, staffMemberId: string, password: string) {
  const [current] = await tx
    .select({ hash: account.password })
    .from(account)
    .where(passwordOf(staffMemberId));
  if (!current?.hash || !(await verifyPassword({ hash: current.hash, password }))) {
    throw new RefusedError("That is not your current password.");
  }
}

type NewPassword = {
  staffMemberId: string;
  password: string;
  /** The one session that goes on. Without it, all of them end. */
  keepSessionId?: string;
};

/**
 * Gives a Staff Member another password, signs them out, also where they had yet to enter a code,
 * and makes any reset link stop working.
 * Not an operation of its own: it does not check who is asking. It is the last step of the
 * operations that do, after lockPassword.
 */
export async function setPassword(
  { db, clock }: Pick<Dependencies, "clock"> & { db: Transaction },
  { staffMemberId, password, keepSessionId }: NewPassword,
) {
  await db
    .update(account)
    .set({ password: await hashPassword(password), updatedAt: clock.now() })
    .where(passwordOf(staffMemberId));
  await db
    .delete(session)
    .where(
      and(
        eq(session.userId, staffMemberId),
        keepSessionId === undefined ? undefined : ne(session.id, keepSessionId),
      ),
    );
  await db.delete(verification).where(codeRequestsOf(staffMemberId));
  await db.delete(passwordReset).where(eq(passwordReset.staffMemberId, staffMemberId));
}

/** Where Better Auth keeps the password of a Staff Member. */
export function passwordOf(staffMemberId: string) {
  return and(eq(account.userId, staffMemberId), eq(account.providerId, "credential"));
}

/**
 * Where Better Auth remembers that a Staff Member entered their password and has yet to enter a
 * code. It keeps nothing else under their id there.
 */
export function codeRequestsOf(staffMemberId: string) {
  return eq(verification.value, staffMemberId);
}
