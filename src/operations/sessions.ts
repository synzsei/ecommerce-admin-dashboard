import { and, desc, eq, gt } from "drizzle-orm";
import type { Dependencies } from "./dependencies";
import type { StaffMember } from "./staff-member";
import { session } from "@/server/db/schema";

/*
 * What browsers call themselves holds the names of others too, for old websites. So the first
 * match counts, and those that also say Chrome or Safari come before these.
 */
const browsers: [RegExp, string][] = [
  [/\bEdg(e|A|iOS)?\//, "Edge"],
  [/\bOPR\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\b(Firefox|FxiOS)\//, "Firefox"],
  [/\b(Chrome|CriOS)\//, "Chrome"],
  [/\bSafari\//, "Safari"],
];
const systems: [RegExp, string][] = [
  [/\biPhone\b/, "iPhone"],
  [/\biPad\b/, "iPad"],
  [/\bAndroid\b/, "Android"],
  [/\bWindows\b/, "Windows"],
  [/\bMac OS X\b/, "Mac"],
  [/\bCrOS\b/, "ChromeOS"],
  [/\bLinux\b/, "Linux"],
];

/** Such as "Chrome on Windows". */
function describeDevice(userAgent: string | null) {
  const find = (names: [RegExp, string][]) =>
    names.find(([pattern]) => pattern.test(userAgent ?? ""))?.[1];
  const browser = find(browsers);
  const system = find(systems);
  if (!browser && !system) return "Unknown device";
  return `${browser ?? "Unknown browser"} on ${system ?? "an unknown device"}`;
}

/** Where the acting Staff Member is signed in, the session used last first. */
export async function listSessions({ db, clock }: Dependencies, actor: StaffMember) {
  const found = await db
    .select({ id: session.id, userAgent: session.userAgent, lastUsedAt: session.updatedAt })
    .from(session)
    .where(and(eq(session.userId, actor.id), gt(session.expiresAt, clock.now())))
    .orderBy(desc(session.updatedAt), session.id);

  return found.map(({ id, userAgent, lastUsedAt }) => ({
    id,
    device: describeDevice(userAgent),
    lastUsedAt,
  }));
}

/** Signs the acting Staff Member out on one device. Does nothing if that has already happened. */
export async function endSession({ db }: Dependencies, actor: StaffMember, id: string) {
  await db.delete(session).where(and(eq(session.id, id), eq(session.userId, actor.id)));
}
