import { randomUUID } from "node:crypto";
import type { Dependencies } from "@/operations/dependencies";
import { acceptInvitation, inviteStaffMember } from "@/operations/invitations";
import type { Role } from "@/operations/roles";
import { setUpStore } from "@/operations/set-up-store";
import type { StaffMember } from "@/operations/staff-member";
import { product } from "@/server/db/schema";
import { owner } from "./people";
import type { createInbox } from "./stand-ins";

type DependenciesWithInbox = Dependencies & { email: ReturnType<typeof createInbox> };

/** Sets up the Store and returns its first Owner, Ada. */
export async function setUpFernway(dependencies: Dependencies) {
  const result = await setUpStore(dependencies, { storeName: "Fernway", owner });
  if (!result.created) throw new Error("Expected the Store to be created");
  return result.owner;
}

/** The token in the link of the newest email to this address, whatever the link is for. */
export function readToken({ email }: Pick<DependenciesWithInbox, "email">, to: string) {
  const newest = email.messages.findLast((message) => message.to === to);
  const token = /\/(?:invitation|reset-password)\/(\S+)/.exec(newest?.text ?? "")?.[1];
  if (!token) throw new Error(`Expected a link to have been sent to ${to}`);
  return token;
}

/** Cleo joins with this Role, by accepting an Invitation from the Staff Member. */
export async function join(dependencies: DependenciesWithInbox, inviter: StaffMember, role: Role) {
  const email = `${role}@fernway.test`;
  await inviteStaffMember(dependencies, inviter, { email, role });
  return acceptInvitation(dependencies, {
    token: readToken(dependencies, email),
    name: "Cleo Hart",
    password: "a long password",
  });
}

/** Goes past operations, because none of them adds a Product yet. */
export async function addProduct(
  { db }: Pick<Dependencies, "db">,
  values: { name: string; categoryId: string },
) {
  await db.insert(product).values({ id: randomUUID(), ...values });
}
