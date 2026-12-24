import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends visitors without a session cookie to sign-in, whatever address they ask for.
 * This does not check that the cookie is genuine: each page does, because it needs the
 * acting Staff Member to call any operation.
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/sign-in" || getSessionCookie(request)) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/sign-in", request.url));
}

export const config = {
  matcher: ["/((?!api/auth/|_next/static/|_next/image|favicon.ico$).*)"],
};
