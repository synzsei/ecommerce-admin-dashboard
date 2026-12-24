/** How a Server Action went: a problem to show, or nothing if it worked. */
export type Outcome = { problem?: string };

export const unexpectedProblem = "That did not work. Try again.";

/** Waits for a Server Action, which may also fail by being out of reach. */
export async function settle(action: Promise<Outcome>): Promise<Outcome> {
  try {
    return await action;
  } catch {
    return { problem: unexpectedProblem };
  }
}
