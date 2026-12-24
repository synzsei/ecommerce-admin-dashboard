import { getAuth } from "@/server/auth";

/*
 * Better Auth would also serve changes to a Staff Member's name, password and sessions here,
 * past the store operations that every change goes through. So only what is listed is served.
 */
const servedPaths = new Set([
  "/api/auth/sign-in/email",
  "/api/auth/two-factor/verify-totp",
  "/api/auth/two-factor/verify-backup-code",
  "/api/auth/sign-out",
]);

export async function POST(request: Request) {
  if (!servedPaths.has(new URL(request.url).pathname)) return new Response(null, { status: 404 });
  return getAuth().handler(request);
}
