import { and, eq, gt, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import type { Dependencies } from "./dependencies";
import { readStore } from "./get-store";
import { createToken, hashToken } from "./link-token";
import { RESET_LINK_MINUTES } from "./password";
import { RefusedError } from "./refused-error";
import { lockPassword, setPassword } from "./set-password";
import { emailInput, passwordInput } from "./staff-member-input";
import type { Database, Transaction } from "@/server/db/database";
import { passwordReset, staffMember } from "@/server/db/schema";

const MINUTE = 60 * 1000;
/** How long to wait before sending another link, so that nobody can flood someone's inbox. */
const PAUSE_MINUTES = 5;

const resetInput = z.object({ token: z.string(), password: passwordInput });

/*
 * Whoever forgot their password is not signed in, so these operations have no acting Staff Member.
 * The token stands in for one.
 */

/**
 * Emails a link for choosing a new password, if the address belongs to a Staff Member who is not
 * Deactivated. It never says whether it did. A page must not show how long this took, or that it
 * failed, because both would give that away.
 */
export async function requestPasswordReset(
  { db, clock, email, addressOf }: Dependencies,
  input: string,
): Promise<void> {
  const address = emailInput.safeParse(input);
  // Without an error, as for any other address that is nobody's.
  if (!address.success) return;

  await db.transaction(async (tx) => {
    const [person] = await tx
      .select({ id: staffMember.id, email: staffMember.email })
      .from(staffMember)
      .where(and(eq(staffMember.email, address.data), isNull(staffMember.deactivatedAt)));
    if (!person) return;

    await lockPassword(tx, person.id);
    const sentAt = clock.now();
    const isTheirs = eq(passwordReset.staffMemberId, person.id);
    const pauseStart = new Date(sentAt.getTime() - PAUSE_MINUTES * MINUTE);
    if ((await tx.$count(passwordReset, and(isTheirs, gt(passwordReset.sentAt, pauseStart)))) > 0) {
      return;
    }

    // Earlier links go on working: anyone can ask, and must not be able to make them stop.
    await tx.delete(passwordReset).where(and(isTheirs, lte(passwordReset.expiresAt, sentAt)));
    const { token, tokenHash } = createToken();
    const expiresAt = new Date(sentAt.getTime() + RESET_LINK_MINUTES * MINUTE);
    await tx
      .insert(passwordReset)
      .values({ tokenHash, staffMemberId: person.id, sentAt, expiresAt });

    // Last, so that an email that cannot be sent leaves nothing behind.
    const { name: storeName } = await readStore(tx);
    await email.send({
      to: person.email,
      subject: `Choose a new password for ${storeName}`,
      text: [
        `Someone, hopefully you, asked to reset your password for ${storeName}.`,
        `Choose a new one here:\n${addressOf(`/reset-password/${token}`)}`,
        `The link works once, for ${RESET_LINK_MINUTES} minutes. If you did not ask for this, ignore it: your password stays as it is.`,
      ].join("\n\n"),
    });
  });
}

const withToken = (token: string) => eq(passwordReset.tokenHash, hashToken(token));

type FoundReset =
  { isOpen: true; staffMemberId: string; email: string } | { isOpen: false; reason: string };

async function findReset(
  db: Database | Transaction,
  { clock }: Pick<Dependencies, "clock">,
  token: string,
): Promise<FoundReset> {
  const [found] = await db
    .select({
      staffMemberId: staffMember.id,
      email: staffMember.email,
      expiresAt: passwordReset.expiresAt,
    })
    .from(passwordReset)
    .innerJoin(staffMember, eq(staffMember.id, passwordReset.staffMemberId))
    .where(and(withToken(token), isNull(staffMember.deactivatedAt)));
  if (!found) {
    return {
      isOpen: false,
      reason:
        "This is not a link we know. It may have been used already, or your password was changed since.",
    };
  }
  const { expiresAt, ...person } = found;
  if (clock.now() >= expiresAt) {
    return {
      isOpen: false,
      reason: `This link has expired. Links like this work for ${RESET_LINK_MINUTES} minutes.`,
    };
  }
  return { isOpen: true, ...person };
}

/** Whose password the link can reset, or why it no longer does. */
export async function findPasswordReset({ db, clock }: Dependencies, token: string) {
  const found = await findReset(db, { clock }, token);
  return found.isOpen ? { isOpen: true as const, email: found.email } : found;
}

/** Gives whoever holds the link a new password, and signs them out everywhere. */
export async function resetPassword(
  { db, clock }: Dependencies,
  input: z.input<typeof resetInput>,
) {
  const { token, password } = resetInput.parse(input);

  await db.transaction(async (tx) => {
    const [link] = await tx.select().from(passwordReset).where(withToken(token));
    // A simultaneous use of the same link waits here, and then finds that it is gone.
    if (link) await lockPassword(tx, link.staffMemberId);
    const found = await findReset(tx, { clock }, token);
    if (!found.isOpen) throw new RefusedError(found.reason);
    await setPassword({ db: tx, clock }, { staffMemberId: found.staffMemberId, password });
  });
}
