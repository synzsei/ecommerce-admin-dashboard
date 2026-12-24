/** How a Server Action went: a problem to show, or nothing if it worked. */
export type Outcome = { problem?: string };

/** Also for when the Server Action could not be reached. */
export const unexpectedProblem = "That did not work. Try again.";
