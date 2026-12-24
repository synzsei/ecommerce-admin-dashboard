import { expect } from "vitest";
import { addStaffMember } from "@/operations/add-staff-member";
import { changeAppearance, getAppearance } from "@/operations/change-appearance";
import { changeDefaultAppearance, getDefaultAppearance } from "@/operations/default-appearance";
import { isAllowed, NotAllowedError } from "@/operations/permissions";
import { setUpStore } from "@/operations/set-up-store";
import type { Dependencies } from "@/operations/dependencies";
import type { StaffMember } from "@/operations/staff-member";
import { ZodError } from "zod";
import { test } from "../support/operations";
import { owner } from "../support/people";

async function setUpFernway(dependencies: Dependencies) {
  const result = await setUpStore(dependencies, { storeName: "Fernway", owner });
  if (!result.created) throw new Error("Expected the Store to be created");
  return result.owner;
}

/** Stands in for accepting an Invitation, which is not possible yet. */
function join({ db, clock }: Dependencies, role: StaffMember["role"]) {
  const person = { name: "Cleo Hart", email: `${role}@fernway.test`, password: "a long password" };
  return db.transaction((tx) => addStaffMember({ db: tx, clock }, { ...person, role }));
}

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
  const cleo = await join(dependencies, "support");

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
  const earlier = await join(dependencies, "support");

  await changeDefaultAppearance(dependencies, ada, { preset: "violet", radius: "subtle" });
  const later = await join(dependencies, "manager");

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
    const actor = await join(dependencies, role);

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
