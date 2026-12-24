import { hashPassword } from "better-auth/crypto";
import { and, eq, ne } from "drizzle-orm";
import type { Dependencies } from "./dependencies";
import type { Transaction } from "@/server/db/database";
import { account, passwordReset, session, staffMember } from "@/server/db/schema";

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

type NewPassword = {
  staffMemberId: string;
  password: string;
  /** The one session that goes on. Without it, all of them end. */
  keepSessionId?: string;
};

/**
 * Gives a Staff Member another password, signs them out, and makes any reset link stop working.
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
  await db.delete(passwordReset).where(eq(passwordReset.staffMemberId, staffMemberId));
}

/** Where Better Auth keeps the password of a Staff Member. */
export function passwordOf(staffMemberId: string) {
  return and(eq(account.userId, staffMemberId), eq(account.providerId, "credential"));
}
