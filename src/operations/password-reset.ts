import { and, eq, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import type { Dependencies } from "./dependencies";
import { readStore } from "./get-store";
import { createToken, hashToken } from "./link-token";
import { RefusedError } from "./refused-error";
import { setPassword } from "./set-password";
import { passwordInput } from "./staff-member-input";
import type { Database, Transaction } from "@/server/db/database";
import { passwordReset, staffMember } from "@/server/db/schema";

const MINUTE = 60 * 1000;
/** How long a link works. */
const LINK_LIFE = 60 * MINUTE;
/** How long to wait before sending another, so that nobody can flood someone's inbox. */
const PAUSE = MINUTE;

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
  address: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [person] = await tx
      .select({ id: staffMember.id, email: staffMember.email })
      .from(staffMember)
      .where(
        and(eq(staffMember.email, address.trim().toLowerCase()), isNull(staffMember.deactivatedAt)),
      );
    if (!person) return;

    const { token, tokenHash } = createToken();
    const sentAt = clock.now();
    const link = { tokenHash, sentAt, expiresAt: new Date(sentAt.getTime() + LINK_LIFE) };
    const replaced = await tx
      .insert(passwordReset)
      .values({ staffMemberId: person.id, ...link })
      .onConflictDoUpdate({
        target: passwordReset.staffMemberId,
        set: link,
        setWhere: lte(passwordReset.sentAt, new Date(sentAt.getTime() - PAUSE)),
      })
      .returning({ sentAt: passwordReset.sentAt });
    if (replaced.length === 0) return;

    // Last, so that an email that cannot be sent leaves the earlier link working.
    const { name: storeName } = await readStore(tx);
    await email.send({
      to: person.email,
      subject: `Choose a new password for ${storeName}`,
      text: [
        `Someone, hopefully you, asked to reset your password for ${storeName}.`,
        `Choose a new one here:\n${addressOf(`/reset-password/${token}`)}`,
        "The link works once, for 1 hour. If you did not ask for this, ignore it: your password stays as it is.",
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
        "This is not a link we know. It may have been used already, or a newer email may have replaced it.",
    };
  }
  const { expiresAt, ...person } = found;
  if (clock.now() >= expiresAt) {
    return { isOpen: false, reason: "This link has expired. Links like this work for 1 hour." };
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
    // A simultaneous use of the same link waits here, and then finds that it is gone.
    await tx.select().from(passwordReset).where(withToken(token)).for("update");
    const found = await findReset(tx, { clock }, token);
    if (!found.isOpen) throw new RefusedError(found.reason);
    await setPassword({ db: tx, clock }, { staffMemberId: found.staffMemberId, password });
  });
}
