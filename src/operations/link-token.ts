import { createHash, randomBytes } from "node:crypto";

/*
 * For links that stand in for signing in. Only the email holds the token itself, and the database
 * its hash, so that reading the database lets nobody in.
 */

export function createToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
