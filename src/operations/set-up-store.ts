import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import type { Dependencies } from "./dependencies";
import type { StaffMember } from "./staff-member";
import { PASSWORD_LENGTH } from "./password";
import { account, staffMember, store } from "@/server/db/schema";

export const storeSetupInput = z.object({
  storeName: z.string().trim().min(1, "Enter the Store's name."),
  owner: z.object({
    name: z.string().trim().min(1, "Enter the Owner's name."),
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
    password: z
      .string()
      .min(PASSWORD_LENGTH.min, `Use at least ${PASSWORD_LENGTH.min} characters.`)
      .max(PASSWORD_LENGTH.max, `Use at most ${PASSWORD_LENGTH.max} characters.`),
  }),
});

/**
 * Creates the Store and its first Owner. It is the only operation without an acting
 * Staff Member, because there is none yet, so it must be reachable only from the setup script.
 * Once the Store exists it does nothing.
 */
export async function setUpStore(
  { db, clock }: Dependencies,
  input: z.input<typeof storeSetupInput>,
): Promise<{ created: true; owner: StaffMember } | { created: false }> {
  const setup = storeSetupInput.parse(input);
  const now = clock.now();
  const owner: StaffMember = {
    id: randomUUID(),
    name: setup.owner.name,
    email: setup.owner.email,
    role: "owner",
  };
  const password = await hashPassword(setup.owner.password);

  return db.transaction(async (tx) => {
    // A simultaneous setup waits here until the other one commits, then finds the row taken.
    const createdStores = await tx
      .insert(store)
      .values({ name: setup.storeName, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: store.id });
    if (createdStores.length === 0) return { created: false as const };

    await tx.insert(staffMember).values({ ...owner, createdAt: now, updatedAt: now });
    // How Better Auth stores an email and password sign-in.
    await tx.insert(account).values({
      id: randomUUID(),
      userId: owner.id,
      providerId: "credential",
      accountId: owner.id,
      password,
      createdAt: now,
      updatedAt: now,
    });
    return { created: true as const, owner };
  });
}
