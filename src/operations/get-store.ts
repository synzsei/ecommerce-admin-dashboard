import type { Dependencies } from "./dependencies";
import type { StaffMember } from "./staff-member";
import { store } from "@/server/db/schema";

/** The Store, as every Staff Member may see it. */
export async function getStore({ db }: Dependencies, _actor: StaffMember) {
  const [found] = await db.select({ name: store.name }).from(store);
  if (!found) throw new Error("The Store has not been set up. Run the setup script first.");
  return found;
}
