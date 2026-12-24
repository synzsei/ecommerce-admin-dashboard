import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, ne } from "drizzle-orm";
import type { Dependencies } from "./dependencies";
import { RefusedError } from "./refused-error";
import type { Transaction } from "@/server/db/database";
import {
  account,
  passwordReset,
  session,
  staffMember,
  verification,
  wrongPassword,
} from "@/server/db/schema";

const MINUTE = 60 * 1000;
/** This many wrong passwords in a row start a block. */
const WRONG_PASSWORDS_TO_BLOCK = 5;
/** How long a block lasts, and also how soon after the last wrong password another adds to it. */
const BLOCK_MINUTES = 15;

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

type InTransaction = Pick<Dependencies, "clock"> & { db: Transaction };

type PasswordCheck = { staffMemberId: string; password: string };

/**
 * Makes a change only if this is the Staff Member's current password, which nothing else can change
 * in the meantime. Repeated wrong ones block every such change for a while, because whoever holds an
 * open session could otherwise go on guessing. Signing in has a limit of its own.
 */
export async function requirePassword<Result>(
  { db, clock }: Pick<Dependencies, "db" | "clock">,
  check: PasswordCheck,
  change: (tx: Transaction) => Promise<Result>,
): Promise<Result> {
  // A refusal is thrown only once the transaction is over, because throwing inside it would also
  // undo the count. Counting after the transaction would let simultaneous guesses through.
  const outcome = await db.transaction(
    async (tx): Promise<{ result: Result } | { error: unknown }> => {
      await lockPassword(tx, check.staffMemberId);
      const problem = await checkPassword({ db: tx, clock }, check);
      if (problem) return { error: new RefusedError(problem) };
      try {
        // A transaction within the other, so that a change that fails is undone on its own.
        return { result: await tx.transaction(change) };
      } catch (error) {
        return { error };
      }
    },
  );
  if ("error" in outcome) throw outcome.error;
  return outcome.result;
}

/** Counts a wrong password, or starts the count again after a right one. Says what is wrong. */
async function checkPassword(
  { db, clock }: InTransaction,
  { staffMemberId, password }: PasswordCheck,
) {
  const now = clock.now();
  const [earlier] = await db
    .select({ count: wrongPassword.count, lastAt: wrongPassword.lastAt })
    .from(wrongPassword)
    .where(eq(wrongPassword.staffMemberId, staffMemberId));
  const blockEnd = (earlier?.lastAt.getTime() ?? 0) + BLOCK_MINUTES * MINUTE;
  const minutesLeft = Math.ceil((blockEnd - now.getTime()) / MINUTE);
  const recentCount = earlier && minutesLeft > 0 ? earlier.count : 0;
  // Not even looking at the password, so that the answer does not tell whether it was right.
  if (recentCount >= WRONG_PASSWORDS_TO_BLOCK) return tooManyWrong(minutesLeft);

  const [current] = await db
    .select({ hash: account.password })
    .from(account)
    .where(passwordOf(staffMemberId));
  if (current?.hash && (await verifyPassword({ hash: current.hash, password }))) {
    await forgetWrongPasswords(db, staffMemberId);
    return null;
  }

  const latest = { count: recentCount + 1, lastAt: now };
  await db
    .insert(wrongPassword)
    .values({ staffMemberId, ...latest })
    .onConflictDoUpdate({ target: wrongPassword.staffMemberId, set: latest });
  return latest.count >= WRONG_PASSWORDS_TO_BLOCK
    ? tooManyWrong(BLOCK_MINUTES)
    : "That is not your current password.";
}

const tooManyWrong = (minutes: number) =>
  `Too many wrong passwords. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;

async function forgetWrongPasswords(db: Transaction, staffMemberId: string) {
  await db.delete(wrongPassword).where(eq(wrongPassword.staffMemberId, staffMemberId));
}

type NewPassword = {
  staffMemberId: string;
  password: string;
  /** The one session that goes on. Without it, all of them end. */
  keepSessionId?: string;
};

/**
 * Gives a Staff Member another password, signs them out, also where they had yet to enter a code,
 * makes any reset link stop working, and forgets wrong guesses at the old password.
 * Not an operation of its own: it does not check who is asking. It is the last step of the
 * operations that do, within requirePassword or after lockPassword.
 */
export async function setPassword(
  { db, clock }: InTransaction,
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
  await forgetWrongPasswords(db, staffMemberId);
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
