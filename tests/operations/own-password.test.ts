import { expect } from "vitest";
import { ZodError } from "zod";
import { changePassword } from "@/operations/own-password";
import { RefusedError } from "@/operations/refused-error";
import { test } from "../support/operations";
import { owner } from "../support/people";
import { canSignIn, signIn } from "../support/sign-in";
import { join, setUpFernway } from "../support/store";

const newPassword = "a brand new password";

test("changing the password ends every session but the one in use", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await join(dependencies, ada, "support");
  const cleos = { email: "support@fernway.test", password: "a long password" };
  const [here, elsewhere, cleo] = await Promise.all([
    signIn(dependencies, owner),
    signIn(dependencies, owner),
    signIn(dependencies, cleos),
  ]);

  await changePassword(dependencies, ada, {
    currentPassword: owner.password,
    newPassword,
    sessionId: here.sessionId,
  });

  expect(await here.findActor()).toMatchObject({ id: ada.id });
  expect(await elsewhere.findActor()).toBeNull();
  expect(await cleo.findActor()).toMatchObject({ email: cleos.email });
  expect(await canSignIn(dependencies, owner)).toBe(false);
  expect(await canSignIn(dependencies, { ...owner, password: newPassword })).toBe(true);
  expect(await canSignIn(dependencies, cleos)).toBe(true);
});

test.for([
  {
    problem: "the current password is wrong",
    input: { currentPassword: "a wrong password", newPassword },
    refusal: RefusedError,
  },
  {
    problem: "the new password is under 8 characters",
    input: { currentPassword: owner.password, newPassword: "1234567" },
    refusal: ZodError,
  },
])("nothing changes when $problem", async ({ input, refusal }, { dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const here = await signIn(dependencies, owner);
  const elsewhere = await signIn(dependencies, owner);

  await expect(
    changePassword(dependencies, ada, { ...input, sessionId: here.sessionId }),
  ).rejects.toThrow(refusal);

  expect(await elsewhere.findActor()).toMatchObject({ id: ada.id });
  expect(await canSignIn(dependencies, owner)).toBe(true);
});
