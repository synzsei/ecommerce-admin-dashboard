import { expect } from "vitest";
import { changeAppearance, getAppearance } from "@/operations/own-appearance";
import { changeDefaultAppearance, getDefaultAppearance } from "@/operations/default-appearance";
import { isAllowed, NotAllowedError } from "@/operations/permissions";
import { ZodError } from "zod";
import { test } from "../support/operations";
import { join, setUpFernway } from "../support/store";

test("the first Owner starts with Lime, Extra round, and the device's mode", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  expect(await getAppearance(dependencies, ada)).toEqual({
    preset: "lime",
    radius: "extra-round",
    mode: "device",
  });
});

test("a Staff Member's choices are kept, each on its own and only for them", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");

  await changeAppearance(dependencies, cleo, { preset: "ocean", radius: "square", mode: "dark" });
  await changeAppearance(dependencies, cleo, { radius: "medium" });

  expect(await getAppearance(dependencies, cleo)).toEqual({
    preset: "ocean",
    radius: "medium",
    mode: "dark",
  });
  expect(await getAppearance(dependencies, ada)).toEqual({
    preset: "lime",
    radius: "extra-round",
    mode: "device",
  });
});

test("an appearance that does not exist is refused", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);

  await expect(
    changeAppearance(dependencies, ada, { mode: "dark", preset: "beige" as never }),
  ).rejects.toThrow(ZodError);

  expect(await getAppearance(dependencies, ada)).toMatchObject({ preset: "lime", mode: "device" });
});

test("changing the Store's default affects only Staff Members added afterwards", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const earlier = await join(dependencies, ada, "support");

  await changeDefaultAppearance(dependencies, ada, { preset: "violet", radius: "subtle" });
  const later = await join(dependencies, ada, "manager");

  expect(await getDefaultAppearance(dependencies, ada)).toEqual({
    preset: "violet",
    radius: "subtle",
  });
  expect(await getAppearance(dependencies, later)).toEqual({
    preset: "violet",
    radius: "subtle",
    mode: "device",
  });
  for (const unaffected of [ada, earlier]) {
    expect(await getAppearance(dependencies, unaffected)).toMatchObject({
      preset: "lime",
      radius: "extra-round",
    });
  }
});

test.for(["admin", "manager", "support"] as const)(
  "the Store's default is not for a Staff Member with the Role %s to change",
  async (role, { dependencies }) => {
    const ada = await setUpFernway(dependencies);
    const actor = await join(dependencies, ada, role);

    expect(isAllowed(actor, "appearance:set-default")).toBe(false);
    await expect(
      changeDefaultAppearance(dependencies, actor, { preset: "rose", radius: "square" }),
    ).rejects.toThrow(NotAllowedError);

    expect(await getDefaultAppearance(dependencies, ada)).toEqual({
      preset: "lime",
      radius: "extra-round",
    });
  },
);
