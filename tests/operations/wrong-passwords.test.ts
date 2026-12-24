import { expect } from "vitest";
import type { Dependencies } from "@/operations/dependencies";
import { changePassword } from "@/operations/own-password";
import { requestPasswordReset, resetPassword } from "@/operations/password-reset";
import { RefusedError } from "@/operations/refused-error";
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
import { canSignIn, signIn } from "../support/sign-in";
import { join, readToken, setUpFernway } from "../support/store";

const { password } = owner;
const start = new Date("2026-03-10T09:00:00Z");
const later = (minutes: number, seconds = 0) =>
  new Date(start.getTime() + (minutes * 60 + seconds) * 1000);

const wrong = "That is not your current password.";
const tooMany = (wait: string) => `Too many wrong passwords. Try again in ${wait}.`;

/** Tries this as the current password, and says why it was refused, if it was. */
async function guess(
  dependencies: Dependencies,
  actor: StaffMember,
  currentPassword: string,
  newPassword = currentPassword,
) {
  try {
    await changePassword(dependencies, actor, { currentPassword, newPassword, sessionId: "none" });
    return null;
  } catch (error) {
    if (error instanceof RefusedError) return error.message;
    throw error;
  }
}

async function guessWrong(dependencies: Dependencies, actor: StaffMember, times: number) {
  const answers: (string | null)[] = [];
  for (let time = 0; time < times; time++) {
    answers.push(await guess(dependencies, actor, `wrong password ${time}`));
  }
  return answers;
}

test("the fifth wrong password in a row blocks even the right one for 15 minutes", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(start);

  expect(await guessWrong(dependencies, ada, 5)).toEqual([
    wrong,
    wrong,
    wrong,
    wrong,
    tooMany("15 minutes"),
  ]);

  expect(await guess(dependencies, ada, password, "a brand new password")).toBe(
    tooMany("15 minutes"),
  );
  dependencies.clock.set(later(5, 1));
  expect(await guess(dependencies, ada, password)).toBe(tooMany("10 minutes"));
  // Trying during the block did not make it longer.
  dependencies.clock.set(later(14, 59));
  expect(await guess(dependencies, ada, password, "a brand new password")).toBe(
    tooMany("1 minute"),
  );
  expect(await canSignIn(dependencies, owner)).toBe(true);

  dependencies.clock.set(later(15));
  expect(await guess(dependencies, ada, password, "a brand new password")).toBeNull();
  expect(await canSignIn(dependencies, { ...owner, password: "a brand new password" })).toBe(true);
});

test("after a block, the next one again takes five wrong passwords", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(start);
  await guessWrong(dependencies, ada, 5);

  dependencies.clock.set(later(15));

  expect(await guessWrong(dependencies, ada, 5)).toEqual([
    wrong,
    wrong,
    wrong,
    wrong,
    tooMany("15 minutes"),
  ]);
});

test("wrong passwords count together only when less than 15 minutes apart", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(start);
  await guessWrong(dependencies, ada, 4);

  dependencies.clock.set(later(15));
  expect(await guessWrong(dependencies, ada, 4)).toEqual([wrong, wrong, wrong, wrong]);

  dependencies.clock.set(later(29, 59));
  expect(await guessWrong(dependencies, ada, 1)).toEqual([tooMany("15 minutes")]);
});

test("a right password starts the count again", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await guessWrong(dependencies, ada, 4);

  expect(await guess(dependencies, ada, password)).toBeNull();

  expect(await guessWrong(dependencies, ada, 4)).toEqual([wrong, wrong, wrong, wrong]);
});

test("a right password starts the count again even when the change is refused after it", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(start);
  const { key, uri } = await startTwoFactorSetup(dependencies, ada);
  await guessWrong(dependencies, ada, 4);

  const code = readCode(uri, later(60));
  await expect(turnOnTwoFactor(dependencies, ada, { key, code, password })).rejects.toThrow(
    "That code is not right.",
  );

  expect(await isTwoFactorOn(dependencies, ada)).toBe(false);
  expect(await guessWrong(dependencies, ada, 4)).toEqual([wrong, wrong, wrong, wrong]);
});

test("simultaneous wrong passwords are all counted", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(start);

  // More than there are database connections, which must not run out while they wait for each other.
  const answers = await Promise.all(
    Array.from({ length: 30 }, (_, index) =>
      guess(dependencies, ada, `wrong password ${index}`, "a brand new password"),
    ),
  );

  expect(answers.filter((answer) => answer === wrong)).toHaveLength(4);
  expect(answers.filter((answer) => answer === tooMany("15 minutes"))).toHaveLength(26);
  expect(await guess(dependencies, ada, password)).toBe(tooMany("15 minutes"));
});

test("every change that asks for the password shares one count", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(start);
  const { key, uri } = await startTwoFactorSetup(dependencies, ada);
  const code = readCode(uri, start);
  await turnOnTwoFactor(dependencies, ada, { key, code, password });

  const changes = (password: string) => [
    () => replaceBackupCodes(dependencies, ada, { password }),
    () => turnOffTwoFactor(dependencies, ada, { password }),
    () => turnOnTwoFactor(dependencies, ada, { key, code, password }),
  ];
  await guessWrong(dependencies, ada, 1);
  for (const change of changes("a wrong password")) await expect(change()).rejects.toThrow(wrong);
  expect(await guessWrong(dependencies, ada, 1)).toEqual([tooMany("15 minutes")]);

  for (const change of changes(password)) {
    await expect(change()).rejects.toThrow(new RefusedError(tooMany("15 minutes")));
  }
  expect(await isTwoFactorOn(dependencies, ada)).toBe(true);
});

test("a block holds for one Staff Member, who can still sign in and reset their password", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");
  dependencies.clock.set(start);
  await guessWrong(dependencies, ada, 5);

  expect(await guess(dependencies, cleo, "a long password")).toBeNull();
  expect(await (await signIn(dependencies, owner)).findActor()).toMatchObject({ id: ada.id });

  await requestPasswordReset(dependencies, owner.email);
  const token = readToken(dependencies, owner.email);
  await resetPassword(dependencies, { token, password: "a brand new password" });

  expect(await canSignIn(dependencies, { ...owner, password: "a brand new password" })).toBe(true);
  // The guesses were at the old password, so they do not count against the new one.
  expect(await guess(dependencies, ada, "a brand new password")).toBeNull();
});
