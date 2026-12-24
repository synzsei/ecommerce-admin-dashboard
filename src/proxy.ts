import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/** The pages for people who are not signed in: signing in, and where the links in emails lead. */
const isPublic = (path: string) =>
  ["/sign-in", "/forgot-password"].includes(path) ||
  ["/invitation/", "/reset-password/"].some((start) => path.startsWith(start));

/**
 * Sends visitors without a session cookie to sign-in, whatever other address they ask for.
 * This does not check that the cookie is genuine: each page does, because it needs the
 * acting Staff Member to call any operation.
 */
export function proxy(request: NextRequest) {
  if (isPublic(request.nextUrl.pathname) || getSessionCookie(request)) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/sign-in", request.url));
}

export const config = {
  matcher: ["/((?!api/auth/|_next/static/|_next/image|favicon.ico$).*)"],
};
