import { setTimeout } from "node:timers/promises";
import { APIError } from "better-auth/api";
import { sql } from "drizzle-orm";
import { afterEach, expect, vi } from "vitest";
import type { Dependencies } from "@/operations/dependencies";
import { changePassword } from "@/operations/own-password";
import { requestPasswordReset, resetPassword } from "@/operations/password-reset";
import { RefusedError } from "@/operations/refused-error";
import { deactivate } from "@/operations/staff";
import type { StaffMember } from "@/operations/staff-member";
import {
  isTwoFactorOn,
  replaceBackupCodes,
  startTwoFactorSetup,
  turnOffTwoFactor,
  turnOnTwoFactor,
} from "@/operations/two-factor";
import { readCode } from "../support/authenticator";
import { test } from "../support/operations";
import { owner } from "../support/people";
import { canSignIn, openBrowser, signIn } from "../support/sign-in";
import { join, readToken, setUpFernway } from "../support/store";
import { setTime, type WithClock } from "../support/time";

const { password } = owner;
const start = new Date("2026-03-10T09:00:00Z");
const later = (seconds: number) => new Date(start.getTime() + seconds * 1000);

/** Turns two-factor on for this Staff Member at the start. */
async function turnOn(
  dependencies: Dependencies & WithClock,
  actor: StaffMember,
  password: string,
) {
  setTime(dependencies, start);
  const { key, uri } = await startTwoFactorSetup(dependencies, actor);
  const code = readCode(uri, start);
  const { backupCodes } = await turnOnTwoFactor(dependencies, actor, { key, code, password });
  return { uri, backupCodes };
}

/** Makes the last step of signing in take half a second, so that something else can come before it. */
async function slowDownSignIn({ db }: Dependencies) {
  await db.execute(sql`
    create function wait_a_moment() returns trigger language plpgsql as
    $$ begin perform pg_sleep(0.5); return new; end $$;
    create trigger slow before insert on session for each row execute function wait_a_moment();
  `);
}

/** A browser in which the password was accepted, and that now asks for a code. */
async function openAtCode(dependencies: Dependencies, credentials = owner) {
  const browser = openBrowser(dependencies);
  await browser.enterPassword(credentials);
  expect(await browser.findSignedIn()).toBeNull();
  return browser;
}

const refusedWith = (code: string) =>
  expect.objectContaining({ body: expect.objectContaining({ code }) });

afterEach(() => {
  vi.useRealTimers();
});

test("two-factor turns on only after a correct code, and signing in then asks for one", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  setTime(dependencies, start);
  const { key, uri } = await startTwoFactorSetup(dependencies, ada);

  const wrong = readCode(uri, later(3600));
  await expect(turnOnTwoFactor(dependencies, ada, { key, code: wrong, password })).rejects.toThrow(
    RefusedError,
  );
  expect(await isTwoFactorOn(dependencies, ada)).toBe(false);
  expect(await (await signIn(dependencies, owner)).findActor()).toMatchObject({ id: ada.id });

  await turnOnTwoFactor(dependencies, ada, { key, code: readCode(uri, start), password });
  expect(await isTwoFactorOn(dependencies, ada)).toBe(true);

  setTime(dependencies, later(60));
  const browser = openBrowser(dependencies);
  await browser.enterPassword(owner);
  expect(await browser.findSignedIn()).toBeNull();
  await browser.enterCode(readCode(uri, later(60)));
  expect(await browser.findSignedIn()).toMatchObject({ actor: { id: ada.id } });
});

test.for([
  { problem: "the password is wrong", change: { password: "a wrong password" } },
  { problem: "it is on already", change: {} },
])("two-factor is not turned on when $problem", async ({ change }, { dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const isAlreadyOn = !change.password;
  const first = isAlreadyOn ? await turnOn(dependencies, ada, password) : undefined;
  setTime(dependencies, start);
  const { key, uri } = await startTwoFactorSetup(dependencies, ada);
  const code = readCode(uri, start);

  await expect(
    turnOnTwoFactor(dependencies, ada, { key, code, password, ...change }),
  ).rejects.toThrow(RefusedError);

  expect(await isTwoFactorOn(dependencies, ada)).toBe(isAlreadyOn);
  if (first) {
    await (await openAtCode(dependencies)).enterCode(readCode(first.uri, start));
  }
});

test.for(["owner", "admin", "manager", "support"] as const)(
  "two-factor is a choice for a Staff Member with the Role %s",
  async (role, { dependencies }) => {
    const ada = await setUpFernway(dependencies);
    const cleo = await join(dependencies, ada, role);
    const cleos = { ...owner, email: cleo.email, password: "a long password" };
    expect(await isTwoFactorOn(dependencies, cleo)).toBe(false);
    expect(await canSignIn(dependencies, cleos)).toBe(true);

    const { uri } = await turnOn(dependencies, cleo, cleos.password);
    const browser = await openAtCode(dependencies, cleos);
    await browser.enterCode(readCode(uri, start));

    expect(await browser.findSignedIn()).toMatchObject({ actor: { id: cleo.id } });
    // Nobody else's sign-in changes.
    expect(await canSignIn(dependencies, owner)).toBe(true);
  },
);

test("each of the ten backup codes signs in once", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { backupCodes } = await turnOn(dependencies, ada, password);
  expect(new Set(backupCodes).size).toBe(10);

  for (const code of backupCodes) {
    const browser = await openAtCode(dependencies);
    await browser.enterBackupCode(code);
    expect(await browser.findSignedIn()).toMatchObject({ actor: { id: ada.id } });
  }

  const browser = await openAtCode(dependencies);
  await expect(browser.enterBackupCode(backupCodes[0]!)).rejects.toThrow(APIError);
  expect(await browser.findSignedIn()).toBeNull();
  // Eleven sign-ins, each with a password to check, come close to the usual five seconds.
}, 30_000);

test("a backup code used twice at the same moment signs in once", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { backupCodes } = await turnOn(dependencies, ada, password);
  const browsers = [await openAtCode(dependencies), await openAtCode(dependencies)];

  const outcomes = await Promise.allSettled(
    browsers.map((browser) => browser.enterBackupCode(backupCodes[0]!)),
  );

  expect(outcomes.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
});

test("new backup codes take the place of the old ones, and need the password", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const old = await turnOn(dependencies, ada, password);

  await expect(
    replaceBackupCodes(dependencies, ada, { password: "a wrong password" }),
  ).rejects.toThrow(RefusedError);
  await (await openAtCode(dependencies)).enterBackupCode(old.backupCodes[0]!);

  const { backupCodes } = await replaceBackupCodes(dependencies, ada, { password });

  const browser = await openAtCode(dependencies);
  await expect(browser.enterBackupCode(old.backupCodes[1]!)).rejects.toThrow(APIError);
  await browser.enterBackupCode(backupCodes[0]!);
  expect(await browser.findSignedIn()).toMatchObject({ actor: { id: ada.id } });
  // The authenticator app goes on working.
  await (await openAtCode(dependencies)).enterCode(readCode(old.uri, start));
});

test("there are no backup codes to make while two-factor is off", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);

  await expect(replaceBackupCodes(dependencies, ada, { password })).rejects.toThrow(RefusedError);
});

test("turning two-factor off needs the password, and signing in then needs no more than that", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await turnOn(dependencies, ada, password);

  await expect(
    turnOffTwoFactor(dependencies, ada, { password: "a wrong password" }),
  ).rejects.toThrow(RefusedError);
  expect(await isTwoFactorOn(dependencies, ada)).toBe(true);
  await openAtCode(dependencies);

  await turnOffTwoFactor(dependencies, ada, { password });

  expect(await isTwoFactorOn(dependencies, ada)).toBe(false);
  expect(await canSignIn(dependencies, owner)).toBe(true);

  const again = await turnOn(dependencies, ada, password);
  await (await openAtCode(dependencies)).enterCode(readCode(again.uri, start));
});

test("after five wrong codes the password has to be entered again", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { uri } = await turnOn(dependencies, ada, password);
  const wrong = readCode(uri, later(3600));
  const browser = await openAtCode(dependencies);

  for (let attempt = 0; attempt < 5; attempt++) {
    await expect(browser.enterCode(wrong)).rejects.toEqual(refusedWith("INVALID_CODE"));
  }

  await expect(browser.enterCode(readCode(uri, start))).rejects.toThrow(APIError);
  expect(await browser.findSignedIn()).toBeNull();
  await (await openAtCode(dependencies)).enterCode(readCode(uri, start));
});

test("ten wrong codes in a row block every code for 15 minutes", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { uri, backupCodes } = await turnOn(dependencies, ada, password);
  const wrong = readCode(uri, later(3600));
  for (let round = 0; round < 2; round++) {
    const browser = await openAtCode(dependencies);
    for (let attempt = 0; attempt < 4; attempt++) {
      await expect(browser.enterCode(wrong)).rejects.toThrow(APIError);
    }
    await expect(browser.enterBackupCode("00000-00000")).rejects.toThrow(APIError);
  }

  setTime(dependencies, later(14 * 60));
  const browser = await openAtCode(dependencies);
  const locked = refusedWith("ACCOUNT_TEMPORARILY_LOCKED");
  await expect(browser.enterCode(readCode(uri, later(14 * 60)))).rejects.toEqual(locked);
  await expect(browser.enterBackupCode(backupCodes[0]!)).rejects.toEqual(locked);
  expect(await browser.findSignedIn()).toBeNull();

  setTime(dependencies, later(15 * 60 + 1));
  await browser.enterCode(readCode(uri, later(15 * 60 + 1)));
  expect(await browser.findSignedIn()).toMatchObject({ actor: { id: ada.id } });
});

test("a code has to follow the password within ten minutes", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { uri } = await turnOn(dependencies, ada, password);
  const browser = await openAtCode(dependencies);

  setTime(dependencies, later(10 * 60 + 1));

  await expect(browser.enterCode(readCode(uri, later(10 * 60 + 1)))).rejects.toEqual(
    refusedWith("INVALID_TWO_FACTOR_COOKIE"),
  );
});

test("a code alone does not sign in", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { uri } = await turnOn(dependencies, ada, password);

  await expect(openBrowser(dependencies).enterCode(readCode(uri, start))).rejects.toThrow(APIError);
});

test("no browser gets to skip the code next time", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { uri } = await turnOn(dependencies, ada, password);
  const browser = await openAtCode(dependencies);
  await browser.enterCode(readCode(uri, start), { trustDevice: true });
  expect(await browser.findSignedIn()).not.toBeNull();

  await browser.enterPassword(owner);

  expect(await browser.findSignedIn()).toBeNull();
});

test("a failed sign-in elsewhere does not disturb someone about to enter their code", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { uri } = await turnOn(dependencies, ada, password);
  const browser = await openAtCode(dependencies);

  expect(await canSignIn(dependencies, { ...owner, password: "a wrong password" })).toBe(false);

  await browser.enterCode(readCode(uri, start));
  expect(await browser.findSignedIn()).not.toBeNull();
});

test("someone Deactivated before they enter their code stays out", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");
  const cleos = { ...owner, email: cleo.email, password: "a long password" };
  const { uri } = await turnOn(dependencies, cleo, cleos.password);
  const browser = await openAtCode(dependencies, cleos);

  await deactivate(dependencies, ada, cleo.id);

  await expect(browser.enterCode(readCode(uri, start))).rejects.toEqual(refusedWith("DEACTIVATED"));
  expect(await browser.findSignedIn()).toBeNull();
});

test("a new password leaves two-factor on, and is needed again before a code", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { uri } = await turnOn(dependencies, ada, password);
  const here = await openAtCode(dependencies);
  await here.enterCode(readCode(uri, start));
  const { sessionId } = (await here.findSignedIn())!;
  const withOldPassword = await openAtCode(dependencies);

  const newPassword = "a brand new password";
  await changePassword(dependencies, ada, { currentPassword: password, newPassword, sessionId });

  await expect(withOldPassword.enterCode(readCode(uri, start))).rejects.toThrow(APIError);
  expect(await withOldPassword.findSignedIn()).toBeNull();
  const browser = await openAtCode(dependencies, { ...owner, password: newPassword });
  await browser.enterCode(readCode(uri, start));
  expect(await browser.findSignedIn()).not.toBeNull();
});

test("nobody gets past the old password, whenever they entered it", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { uri } = await turnOn(dependencies, ada, password);
  let current = password;
  for (const [round, delay] of [0, 20, 40, 60, 80, 100].entries()) {
    // Each round has to wait out the pause between two emails.
    const now = later((round + 1) * 5 * 60);
    setTime(dependencies, now);
    await requestPasswordReset(dependencies, owner.email);
    const token = readToken(dependencies, owner.email);
    const next = `password number ${delay}`;
    const browser = openBrowser(dependencies);

    const resetting = resetPassword(dependencies, { token, password: next });
    await setTimeout(delay);
    await Promise.allSettled([browser.enterPassword({ ...owner, password: current }), resetting]);

    await expect(browser.enterCode(readCode(uri, now)), `after ${delay} ms`).rejects.toThrow(
      APIError,
    );
    current = next;
  }
});

test("a sign-in that is under way when two-factor is turned on does not skip the code", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await slowDownSignIn(dependencies);
  const browser = openBrowser(dependencies);

  const signingIn = browser.enterPassword(owner);
  await setTimeout(200);
  await turnOn(dependencies, ada, password);

  await expect(signingIn).rejects.toThrow(APIError);
  expect(await browser.findSignedIn()).toBeNull();
});

test("a code that is being checked while the password changes does not sign in", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { sessionId } = await signIn(dependencies, owner);
  const { uri } = await turnOn(dependencies, ada, password);
  const browser = await openAtCode(dependencies);
  await slowDownSignIn(dependencies);

  const checking = browser.enterCode(readCode(uri, start));
  await setTimeout(100);
  await changePassword(dependencies, ada, {
    currentPassword: password,
    newPassword: "a brand new password",
    sessionId,
  });

  await expect(checking).rejects.toThrow(APIError);
  expect(await browser.findSignedIn()).toBeNull();
});
