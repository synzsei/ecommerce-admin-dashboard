import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";
import { RefusedError } from "./refused-error";

/** The name of the rule that Postgres refused a change by, if this is such an error. */
export function readBrokenConstraint(error: unknown) {
  const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
  return cause instanceof DatabaseError ? cause.constraint : undefined;
}

/**
 * Turns the error of a rule that Postgres itself checks into a refusal, with the message for that
 * constraint. Such a rule also holds for two people at the same moment. Any other error stays.
 */
export function explainConstraint(error: unknown, messages: Record<string, string>) {
  const constraint = readBrokenConstraint(error);
  const message = constraint && messages[constraint];
  return message ? new RefusedError(message) : error;
}
