import { expect } from "vitest";
import { ZodError } from "zod";
import type { Dependencies } from "@/operations/dependencies";
import { changePassword } from "@/operations/own-password";
import {
  findPasswordReset,
  requestPasswordReset,
  resetPassword,
} from "@/operations/password-reset";
import { RefusedError } from "@/operations/refused-error";
import { test } from "../support/operations";
import { owner } from "../support/people";
import { canSignIn, signIn } from "../support/sign-in";
import { deactivate, readToken, setUpFernway } from "../support/store";

const password = "a brand new password";

async function expectClosed(dependencies: Dependencies, token: string, reason: RegExp) {
  expect(await findPasswordReset(dependencies, token)).toEqual({
    isOpen: false,
    reason: expect.stringMatching(reason),
  });
  const resetting = resetPassword(dependencies, { token, password: "not this password" });
  await expect(resetting).rejects.toThrow(RefusedError);
  await expect(resetting).rejects.toThrow(reason);
  expect(await canSignIn(dependencies, { ...owner, password: "not this password" })).toBe(false);
}

test("a forgotten password is replaced through an emailed link, ending every session", async ({
  dependencies,
}) => {
  await setUpFernway(dependencies);
  const device = await signIn(dependencies, owner);

  await requestPasswordReset(dependencies, " Ada@Fernway.test ");

  expect(dependencies.email.messages).toEqual([
    {
      to: owner.email,
      subject: "Choose a new password for Fernway",
      text: expect.stringContaining("https://dashboard.test/reset-password/"),
    },
  ]);
  const token = readToken(dependencies, owner.email);
  expect(await findPasswordReset(dependencies, token)).toEqual({
    isOpen: true,
    email: owner.email,
  });
  expect(await device.findActor()).not.toBeNull();

  await resetPassword(dependencies, { token, password });

  expect(await device.findActor()).toBeNull();
  expect(await canSignIn(dependencies, owner)).toBe(false);
  expect(await canSignIn(dependencies, { ...owner, password })).toBe(true);
});

test("a reset link works until an hour has passed", async ({ dependencies }) => {
  await setUpFernway(dependencies);
  dependencies.clock.set(new Date("2026-03-10T09:00:00Z"));
  await requestPasswordReset(dependencies, owner.email);
  const token = readToken(dependencies, owner.email);

  dependencies.clock.set(new Date("2026-03-10T10:00:00Z"));
  await expectClosed(dependencies, token, /expired/);

  dependencies.clock.set(new Date("2026-03-10T09:59:59Z"));
  await resetPassword(dependencies, { token, password });
  expect(await canSignIn(dependencies, { ...owner, password })).toBe(true);
});

test("a reset link works only once", async ({ dependencies }) => {
  await setUpFernway(dependencies);
  await requestPasswordReset(dependencies, owner.email);
  const token = readToken(dependencies, owner.email);

  const outcomes = await Promise.allSettled([
    resetPassword(dependencies, { token, password }),
    resetPassword(dependencies, { token, password }),
  ]);

  expect(outcomes.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
  await expectClosed(dependencies, token, /used already/);
});

test("a link that was never sent does not work", async ({ dependencies }) => {
  await setUpFernway(dependencies);

  await expectClosed(dependencies, "made-up", /not a link we know/);
});

test("a password that is too short is refused, and the link still works", async ({
  dependencies,
}) => {
  await setUpFernway(dependencies);
  await requestPasswordReset(dependencies, owner.email);
  const token = readToken(dependencies, owner.email);

  await expect(resetPassword(dependencies, { token, password: "1234567" })).rejects.toThrow(
    ZodError,
  );

  await resetPassword(dependencies, { token, password });
  expect(await canSignIn(dependencies, { ...owner, password })).toBe(true);
});

test("asking gives the same answer whether or not the email exists", async ({ dependencies }) => {
  await setUpFernway(dependencies);

  const answers = [
    await requestPasswordReset(dependencies, owner.email),
    await requestPasswordReset(dependencies, "nobody@fernway.test"),
    await requestPasswordReset(dependencies, "not an address"),
  ];

  expect(answers).toEqual([undefined, undefined, undefined]);
  expect(dependencies.email.messages.map(({ to }) => to)).toEqual([owner.email]);
});

test("asking again replaces the link, but not within a minute", async ({ dependencies }) => {
  await setUpFernway(dependencies);
  dependencies.clock.set(new Date("2026-03-10T09:00:00Z"));
  await Promise.all([
    requestPasswordReset(dependencies, owner.email),
    requestPasswordReset(dependencies, owner.email),
  ]);
  const first = readToken(dependencies, owner.email);

  dependencies.clock.set(new Date("2026-03-10T09:00:59Z"));
  await requestPasswordReset(dependencies, owner.email);
  expect(dependencies.email.messages).toHaveLength(1);
  expect(await findPasswordReset(dependencies, first)).toMatchObject({ isOpen: true });

  dependencies.clock.set(new Date("2026-03-10T09:01:00Z"));
  await requestPasswordReset(dependencies, owner.email);
  expect(dependencies.email.messages).toHaveLength(2);
  await expectClosed(dependencies, first, /a newer email may have replaced it/);
  await resetPassword(dependencies, { token: readToken(dependencies, owner.email), password });
});

test("a Deactivated Staff Member cannot reset their way back in", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(new Date("2026-03-10T09:00:00Z"));
  await requestPasswordReset(dependencies, owner.email);
  const sentBefore = readToken(dependencies, owner.email);

  await deactivate(dependencies, ada);

  await expectClosed(dependencies, sentBefore, /not a link we know/);
  dependencies.clock.set(new Date("2026-03-10T09:30:00Z"));
  await requestPasswordReset(dependencies, owner.email);
  expect(dependencies.email.messages).toHaveLength(1);
});

test("changing the password makes a link that was sent before stop working", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { sessionId } = await signIn(dependencies, owner);
  await requestPasswordReset(dependencies, owner.email);
  const token = readToken(dependencies, owner.email);

  await changePassword(dependencies, ada, {
    currentPassword: owner.password,
    newPassword: password,
    sessionId,
  });

  await expectClosed(dependencies, token, /not a link we know/);
});

test("a link whose email cannot be sent does not replace the one before", async ({
  dependencies,
}) => {
  await setUpFernway(dependencies);
  dependencies.clock.set(new Date("2026-03-10T09:00:00Z"));
  await requestPasswordReset(dependencies, owner.email);
  const token = readToken(dependencies, owner.email);
  const offline = {
    ...dependencies,
    email: { send: () => Promise.reject(new Error("No email today.")) },
  };

  dependencies.clock.set(new Date("2026-03-10T09:30:00Z"));
  await expect(requestPasswordReset(offline, owner.email)).rejects.toThrow("No email today.");

  expect(await findPasswordReset(dependencies, token)).toMatchObject({ isOpen: true });
});
