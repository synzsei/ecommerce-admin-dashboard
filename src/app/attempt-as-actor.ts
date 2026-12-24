import { refresh } from "next/cache";
import type { StaffMember } from "@/operations/staff-member";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { attempt } from "./attempt";

/** For a Server Action by which the acting Staff Member changes something that pages show. */
export async function attemptAsActor(change: (actor: StaffMember) => Promise<void>) {
  const actor = await requireActingStaffMember();
  const outcome = await attempt(() => change(actor));
  // Also after a refusal, which may mean that the page was out of date.
  refresh();
  return outcome;
}
