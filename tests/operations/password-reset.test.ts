import { setTimeout } from "node:timers/promises";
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
import { deactivate, maySignIn, reactivate } from "@/operations/staff";
import { test } from "../support/operations";
import { owner } from "../support/people";
import { canSignIn, signIn } from "../support/sign-in";
import { join, readToken, setUpFernway } from "../support/store";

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

test("asking again sends another link, but only after five minutes, and the first still works", async ({
  dependencies,
}) => {
  await setUpFernway(dependencies);
  dependencies.clock.set(new Date("2026-03-10T09:00:00Z"));
  await Promise.all([
    requestPasswordReset(dependencies, owner.email),
    requestPasswordReset(dependencies, owner.email),
  ]);
  const first = readToken(dependencies, owner.email);
  dependencies.clock.set(new Date("2026-03-10T09:04:59Z"));
  await requestPasswordReset(dependencies, owner.email);
  expect(dependencies.email.messages).toHaveLength(1);

  dependencies.clock.set(new Date("2026-03-10T09:05:00Z"));
  await requestPasswordReset(dependencies, owner.email);

  expect(dependencies.email.messages).toHaveLength(2);
  const second = readToken(dependencies, owner.email);
  expect(await findPasswordReset(dependencies, second)).toMatchObject({ isOpen: true });
  // Otherwise anyone could make someone else's link stop working, by asking again.
  await resetPassword(dependencies, { token: first, password });
  await expectClosed(dependencies, second, /not a link we know/);
});

test("a Deactivated Staff Member cannot reset their way back in", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const bo = await join(dependencies, ada, "owner");
  dependencies.clock.set(new Date("2026-03-10T09:00:00Z"));
  await requestPasswordReset(dependencies, owner.email);
  const sentBefore = readToken(dependencies, owner.email);

  await deactivate(dependencies, bo, ada.id);

  await expectClosed(dependencies, sentBefore, /not a link we know/);
  dependencies.clock.set(new Date("2026-03-10T09:30:00Z"));
  const before = dependencies.email.messages.length;
  await requestPasswordReset(dependencies, owner.email);
  expect(dependencies.email.messages).toHaveLength(before);
});

test("deactivating someone works while they are resetting their password", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");
  // Spread over the time that a reset takes, because one round could go well by luck.
  for (const delay of [0, 20, 40, 60, 80, 100]) {
    dependencies.clock.set(new Date(dependencies.clock.now().getTime() + 5 * 60 * 1000));
    await requestPasswordReset(dependencies, cleo.email);
    const token = readToken(dependencies, cleo.email);
    await signIn(dependencies, { email: cleo.email, password: "a long password" });

    const resetting = resetPassword(dependencies, { token, password: "a long password" });
    await setTimeout(delay);
    const [deactivating, outcome] = await Promise.allSettled([
      deactivate(dependencies, ada, cleo.id),
      resetting,
    ]);

    expect(deactivating, `after ${delay} ms`).toMatchObject({ status: "fulfilled" });
    if (outcome.status === "rejected") expect(outcome.reason).toBeInstanceOf(RefusedError);
    expect(await maySignIn(dependencies, cleo.id)).toBe(false);
    await reactivate(dependencies, ada, cleo.id);
  }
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

test("a link that is still being sent stops working too when the password changes", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { sessionId } = await signIn(dependencies, owner);
  const slow = {
    ...dependencies,
    email: {
      async send(message: Parameters<typeof dependencies.email.send>[0]) {
        await dependencies.email.send(message);
        await setTimeout(300);
      },
    },
  };

  const asking = requestPasswordReset(slow, owner.email);
  await expect.poll(() => dependencies.email.messages.length).toBe(1);
  await changePassword(dependencies, ada, {
    currentPassword: owner.password,
    newPassword: password,
    sessionId,
  });
  await asking;

  await expectClosed(dependencies, readToken(dependencies, owner.email), /not a link we know/);
});

test("a reset and a change of password at the same moment do not get in each other's way", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { sessionId } = await signIn(dependencies, owner);
  await requestPasswordReset(dependencies, owner.email);
  const token = readToken(dependencies, owner.email);

  const outcomes = await Promise.allSettled([
    changePassword(dependencies, ada, {
      currentPassword: owner.password,
      newPassword: "changed to this",
      sessionId,
    }),
    resetPassword(dependencies, { token, password }),
  ]);

  // Whichever came second finds that the other has made it impossible.
  const failures = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
  expect(failures).toEqual([expect.any(RefusedError)]);
});

test("nobody stays signed in with the old password, whenever they signed in", async ({
  dependencies,
}) => {
  await setUpFernway(dependencies);
  let current = owner.password;
  for (const delay of [0, 20, 40, 60, 80, 100]) {
    // Each round has to wait out the pause between two emails.
    dependencies.clock.set(new Date(dependencies.clock.now().getTime() + 5 * 60 * 1000));
    await requestPasswordReset(dependencies, owner.email);
    const token = readToken(dependencies, owner.email);
    const next = `password number ${delay}`;

    const resetting = resetPassword(dependencies, { token, password: next });
    await setTimeout(delay);
    const [signingIn] = await Promise.allSettled([
      signIn(dependencies, { ...owner, password: current }),
      resetting,
    ]);

    if (signingIn.status === "fulfilled") {
      expect(await signingIn.value.findActor(), `after ${delay} ms`).toBeNull();
    }
    current = next;
  }
});

test("a link whose email cannot be sent leaves the one before working", async ({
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
