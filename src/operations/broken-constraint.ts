import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";
import { RefusedError } from "./refused-error";

/**
 * Turns the error of a rule that Postgres itself checks into a refusal, with the message for that
 * constraint. Such a rule also holds for two people at the same moment. Any other error stays.
 */
export function explainConstraint(error: unknown, messages: Record<string, string>) {
  const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
  const constraint = cause instanceof DatabaseError ? cause.constraint : undefined;
  const message = constraint && messages[constraint];
  return message ? new RefusedError(message) : error;
}
