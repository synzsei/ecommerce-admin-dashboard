"use server";

import { cookies } from "next/headers";
import { MODE_COOKIE, toMode, type Mode } from "./mode";

/** The longest that browsers keep a cookie: 400 days. */
const COOKIE_LIFETIME = 400 * 24 * 60 * 60;

/** Keeps the chosen mode. Done by the server, because Safari drops cookies set by a page after a week. */
export async function keepMode(mode: Mode) {
  // Anyone can call this with anything, whatever its type says.
  (await cookies()).set(MODE_COOKIE, toMode(mode), {
    maxAge: COOKIE_LIFETIME,
    httpOnly: true,
    sameSite: "lax",
  });
}
