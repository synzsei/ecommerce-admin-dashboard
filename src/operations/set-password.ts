import { hashPassword } from "better-auth/crypto";
import { and, eq, ne } from "drizzle-orm";
import type { Dependencies } from "./dependencies";
import type { Transaction } from "@/server/db/database";
import { account, passwordReset, session } from "@/server/db/schema";

type NewPassword = {
  staffMemberId: string;
  password: string;
  /** The one session that goes on. Without it, all of them end. */
  keepSessionId?: string;
};

/**
 * Gives a Staff Member another password, signs them out, and makes any reset link stop working.
 * Not an operation of its own: it does not check who is asking. It is the last step of the
 * operations that do.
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
