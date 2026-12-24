import { APIError } from "better-auth/api";
import type { Dependencies } from "@/operations/dependencies";
import { createAuth, findSignedIn } from "@/server/auth";

type Credentials = { email: string; password: string };

const authFor = ({ db }: Dependencies) =>
  createAuth(db, {
    baseURL: "https://dashboard.test",
    secret: "only-used-by-operation-tests-0123456789",
  });

/** Signs in the way the dashboard does, from a device that sends this as its browser's name. */
export async function signIn(
  dependencies: Dependencies,
  { email, password }: Credentials,
  { userAgent = "" } = {},
) {
  const auth = authFor(dependencies);
  const { headers } = await auth.api.signInEmail({
    body: { email, password },
    headers: { "user-agent": userAgent },
    returnHeaders: true,
  });
  const cookie = headers
    .getSetCookie()
    .map((set) => set.split(";")[0])
    .join("; ");

  const visit = () => findSignedIn(auth, new Headers({ cookie }));
  const signedIn = await visit();
  if (!signedIn) throw new Error("Expected the new session to work");
  return {
    sessionId: signedIn.sessionId,
    /** Opens a page, and says who the dashboard takes the device for, if it is still signed in. */
    findActor: async () => (await visit())?.actor ?? null,
  };
}

export async function canSignIn(dependencies: Dependencies, credentials: Credentials) {
  try {
    await signIn(dependencies, credentials);
    return true;
  } catch (error) {
    if (error instanceof APIError && error.status === "UNAUTHORIZED") return false;
    throw error;
  }
}
