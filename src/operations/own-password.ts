import { verifyPassword } from "better-auth/crypto";
import { z } from "zod";
import type { Dependencies } from "./dependencies";
import { RefusedError } from "./refused-error";
import { lockPassword, passwordOf, setPassword } from "./set-password";
import type { StaffMember } from "./staff-member";
import { passwordInput } from "./staff-member-input";
import { account } from "@/server/db/schema";

const passwordChange = z.object({
  currentPassword: z.string(),
  newPassword: passwordInput,
  /** The session that the acting Staff Member is using, which goes on. */
  sessionId: z.string(),
});

/** Changes the acting Staff Member's password, and signs them out everywhere else. */
export async function changePassword(
  { db, clock }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof passwordChange>,
) {
  const { currentPassword, newPassword, sessionId } = passwordChange.parse(input);

  await db.transaction(async (tx) => {
    await lockPassword(tx, actor.id);
    const [current] = await tx
      .select({ hash: account.password })
      .from(account)
      .where(passwordOf(actor.id));
    if (
      !current?.hash ||
      !(await verifyPassword({ hash: current.hash, password: currentPassword }))
    ) {
      throw new RefusedError("That is not your current password.");
    }
    await setPassword(
      { db: tx, clock },
      { staffMemberId: actor.id, password: newPassword, keepSessionId: sessionId },
    );
  });
}
