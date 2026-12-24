import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { StaffMember } from "@/operations/staff-member";
import { getAuth } from "./auth";

/** The signed-in Staff Member behind this request, if any. Looked up once per request. */
export const findActingStaffMember = cache(async (): Promise<StaffMember | null> => {
  // Reading the headers first tells Next.js, while building, that the page needs a request.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  // Deactivating ends every session, but someone may have been signing in at that very moment.
  if (!session || session.user.deactivatedAt) return null;
  const { id, name, email, role } = session.user;
  return { id, name, email, role };
});

/** For every page in the dashboard's shell, and what it calls: who is acting, or off to sign-in. */
export async function requireActingStaffMember() {
  return (await findActingStaffMember()) ?? redirect("/sign-in");
}
