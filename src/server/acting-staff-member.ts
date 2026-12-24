import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { findSignedIn, getAuth } from "./auth";

/** Looked up once per request. */
const findSignedInHere = cache(async () => {
  // Reading the headers first tells Next.js, while building, that the page needs a request.
  const requestHeaders = await headers();
  return findSignedIn(getAuth(), requestHeaders);
});

/** The signed-in Staff Member behind this request, if any. */
export async function findActingStaffMember() {
  return (await findSignedInHere())?.actor ?? null;
}

/** For what also needs to know which of their sessions the acting Staff Member is using. */
export async function requireSignedIn() {
  return (await findSignedInHere()) ?? redirect("/sign-in");
}

/** For every page in the dashboard's shell, and what it calls: who is acting, or off to sign-in. */
export async function requireActingStaffMember() {
  return (await requireSignedIn()).actor;
}
