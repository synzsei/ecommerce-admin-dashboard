import { ZodError } from "zod";
import { NotAllowedError } from "@/operations/permissions";
import { RefusedError } from "@/operations/refused-error";
import { unexpectedProblem, type Outcome } from "./outcome";

/**
 * Makes a change for a Server Action. The browser is told why it was refused, but no more than
 * that it failed when something else went wrong.
 */
export async function attempt(change: () => Promise<unknown>): Promise<Outcome> {
  try {
    await change();
    return {};
  } catch (error) {
    if (error instanceof RefusedError) return { problem: error.message };
    if (error instanceof ZodError) return { problem: error.issues[0]?.message };
    if (error instanceof NotAllowedError) return { problem: "Your Role does not allow this." };
    console.error(error);
    return { problem: unexpectedProblem };
  }
}
