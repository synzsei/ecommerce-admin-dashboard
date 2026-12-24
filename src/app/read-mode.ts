import { cookies } from "next/headers";
import { MODE_COOKIE, toMode } from "./mode";

/** The mode chosen in this browser. */
export async function readMode() {
  return toMode((await cookies()).get(MODE_COOKIE)?.value);
}
