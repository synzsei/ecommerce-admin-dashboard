import { APIError } from "better-auth/api";
import type { Dependencies } from "@/operations/dependencies";
import { createAuth, findSignedIn } from "@/server/auth";
import { testSecret } from "./secret";

type Credentials = { email: string; password: string };

/** A browser at the sign-in page, which sends this as its name. It keeps cookies, as browsers do. */
export function openBrowser({ db }: Dependencies, { userAgent = "" } = {}) {
  const auth = createAuth(db, { baseURL: "https://dashboard.test", secret: testSecret });
  const cookies = new Map<string, string>();

  const readHeaders = () =>
    new Headers({
      "user-agent": userAgent,
      cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
    });
  const keepCookies = ({ headers }: { headers: Headers }) => {
    for (const cookie of headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
      if (/max-age=0/i.test(cookie)) cookies.delete(name!);
      else cookies.set(name!, value!);
    }
  };

  return {
    async enterPassword({ email, password }: Credentials) {
      const body = { email, password };
      keepCookies(
        await auth.api.signInEmail({ body, headers: readHeaders(), returnHeaders: true }),
      );
    },
    /** From the authenticator app. Anything else that the endpoint takes can be sent along. */
    async enterCode(code: string, more: { trustDevice?: boolean } = {}) {
      const body = { code, ...more };
      keepCookies(await auth.api.verifyTOTP({ body, headers: readHeaders(), returnHeaders: true }));
    },
    async enterBackupCode(code: string) {
      const body = { code };
      keepCookies(
        await auth.api.verifyBackupCode({ body, headers: readHeaders(), returnHeaders: true }),
      );
    },
    /** Opens a page, and says who the dashboard takes the browser for, if it is signed in. */
    findSignedIn: () => findSignedIn(auth, readHeaders()),
  };
}

/** Signs in the way the dashboard does, from a device that sends this as its browser's name. */
export async function signIn(
  dependencies: Dependencies,
  credentials: Credentials,
  device: { userAgent?: string } = {},
) {
  const browser = openBrowser(dependencies, device);
  await browser.enterPassword(credentials);
  const signedIn = await browser.findSignedIn();
  if (!signedIn) throw new Error("Expected the new session to work");
  return {
    sessionId: signedIn.sessionId,
    /** Opens a page, and says who the dashboard takes the device for, if it is still signed in. */
    findActor: async () => (await browser.findSignedIn())?.actor ?? null,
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
