import { unstable_rethrow } from "next/navigation";
import type { ChangeResult } from "@/components/change-message";

/** How a Server Action went: a problem to show, or nothing if it worked. */
export type Outcome = {
  problem?: string;
  /** The page of whatever is in the way, if there is one. */
  link?: ChangeResult["link"];
};

/** Also has the id of what was created, for opening its page. */
export type CreateOutcome = Outcome & { id?: string };

export const unexpectedProblem = "That did not work. Try again.";

/** Waits for a Server Action, which may also fail by being out of reach. */
export async function settle(action: Promise<Outcome>): Promise<Outcome> {
  try {
    return await action;
  } catch {
    return { problem: unexpectedProblem };
  }
}

/**
 * Whether this error of a Server Action only says that it leads to another page, as it does when
 * the session has ended.
 */
export function isLeadingElsewhere(error: unknown) {
  try {
    unstable_rethrow(error);
    return false;
  } catch {
    return true;
  }
}
