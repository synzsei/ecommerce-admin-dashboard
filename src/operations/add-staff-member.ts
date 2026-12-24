import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { Dependencies } from "./dependencies";
import type { StaffMember } from "./staff-member";
import type { Transaction } from "@/server/db/database";
import { account, staffMember, store } from "@/server/db/schema";

type NewStaffMember = Omit<StaffMember, "id"> & { password: string };

/**
 * Adds a Staff Member, who starts with the Store's default appearance.
 * Not an operation of its own: it asks for no permission and checks no input. It is the last step
 * of the operations that decide who may join.
 */
export async function addStaffMember(
  { db, clock }: Pick<Dependencies, "clock"> & { db: Transaction },
  { password, ...person }: NewStaffMember,
): Promise<StaffMember> {
  const now = clock.now();
  const added: StaffMember = { id: randomUUID(), ...person };
  const [defaults] = await db
    .select({ themePreset: store.defaultThemePreset, cornerRadius: store.defaultCornerRadius })
    .from(store);
  if (!defaults) throw new Error("The Store has to exist before its Staff Members.");

  await db.insert(staffMember).values({ ...added, ...defaults, createdAt: now, updatedAt: now });
  // How Better Auth stores an email and password sign-in.
  await db.insert(account).values({
    id: randomUUID(),
    userId: added.id,
    providerId: "credential",
    accountId: added.id,
    password: await hashPassword(password),
    createdAt: now,
    updatedAt: now,
  });
  return added;
}
