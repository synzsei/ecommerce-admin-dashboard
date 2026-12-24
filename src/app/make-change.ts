import { refresh } from "next/cache";
import type { StaffMember } from "@/operations/staff-member";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { attempt } from "./attempt";

type MakeChangeOptions = {
  /**
   * A refusal may mean that the page was out of date, so it is refreshed then too. Not for a form
   * that would disappear with what it was about, and with it why the change was refused.
   */
  refreshesAfterRefusal?: boolean;
  /**
   * Not for a change after which the page has nothing to show, because what it was about is gone.
   * The browser then has to open another one.
   */
  refreshesAfterSuccess?: boolean;
};

/** Makes a change for a Server Action as whoever is signed in, and refreshes the page. */
export async function makeChange(
  change: (actor: StaffMember) => Promise<void>,
  { refreshesAfterRefusal = true, refreshesAfterSuccess = true }: MakeChangeOptions = {},
) {
  const actor = await requireActingStaffMember();
  const outcome = await attempt(() => change(actor));
  if (outcome.problem ? refreshesAfterRefusal : refreshesAfterSuccess) refresh();
  return outcome;
}
