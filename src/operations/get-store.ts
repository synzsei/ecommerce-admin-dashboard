import type { Dependencies } from "./dependencies";
import type { StaffMember } from "./staff-member";
import type { Database, Transaction } from "@/server/db/database";
import { store } from "@/server/db/schema";

/** The Store, as every Staff Member may see it. The rest is in getStoreSettings. */
export async function getStore({ db }: Dependencies, _actor: StaffMember) {
  return readStore(db);
}

/** For operations that need it themselves. */
export async function readStore(db: Database | Transaction) {
  const [found] = await db
    .select({
      name: store.name,
      logo: store.logo,
      currency: store.currency,
      timeZone: store.timeZone,
    })
    .from(store);
  if (!found) throw new Error("The Store has not been set up. Run the setup script first.");
  return found;
}
