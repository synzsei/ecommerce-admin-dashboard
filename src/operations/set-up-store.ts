import { z } from "zod";
import { addStaffMember } from "./add-staff-member";
import type { Dependencies } from "./dependencies";
import type { StaffMember } from "./staff-member";
import { emailInput, passwordInput } from "./staff-member-input";
import { storeNameInput } from "./store-name-input";
import { store } from "@/server/db/schema";

const storeSetupInput = z.object({
  storeName: storeNameInput,
  owner: z.object({
    name: z.string().trim().min(1, "Enter the Owner's name."),
    email: emailInput,
    password: passwordInput,
  }),
});

/*
 * These operations have no acting Staff Member, because there is none yet.
 * Only the setup script may call them.
 */

export async function isStoreSetUp({ db }: Dependencies) {
  return (await db.$count(store)) > 0;
}

/**
 * Creates the Store and its first Owner.
 * Once the Store exists it does nothing.
 */
export async function setUpStore(
  { db, clock }: Dependencies,
  input: z.input<typeof storeSetupInput>,
): Promise<{ created: true; owner: StaffMember } | { created: false }> {
  const setup = storeSetupInput.parse(input);

  return db.transaction(async (tx) => {
    // A simultaneous setup waits here until the other one commits, then finds the row taken.
    const createdStores = await tx
      .insert(store)
      .values({ name: setup.storeName, createdAt: clock.now() })
      .onConflictDoNothing()
      .returning({ id: store.id });
    if (createdStores.length === 0) return { created: false as const };

    const owner = await addStaffMember({ db: tx, clock }, { ...setup.owner, role: "owner" });
    return { created: true as const, owner };
  });
}
