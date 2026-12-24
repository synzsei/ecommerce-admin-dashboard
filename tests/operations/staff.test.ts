import { expect } from "vitest";
import { listActivity } from "@/operations/activity";
import { changeRole, deactivate, listStaff, reactivate } from "@/operations/staff";
import { NotAllowedError } from "@/operations/permissions";
import { RefusedError } from "@/operations/refused-error";
import { ZodError } from "zod";
import { test } from "../support/operations";
import { join, setUpFernway } from "../support/store";

test("changing a Role shows in the staff list and in the Activity Log", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");
  dependencies.clock.set(new Date("2026-03-12T10:30:00Z"));

  await changeRole(dependencies, ada, cleo.id, "manager");

  expect(await listStaff(dependencies, ada)).toContainEqual(
    expect.objectContaining({ id: cleo.id, name: "Cleo Hart", role: "manager" }),
  );
  const { entries } = await listActivity(dependencies, ada);
  expect(entries[0]).toMatchObject({
    at: new Date("2026-03-12T10:30:00Z"),
    by: "Ada Park",
    description: "Changed the Role of Cleo Hart from Support to Manager",
  });
});

test("a Deactivated Staff Member keeps their name on what they did, and can be reactivated", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "admin");
  const dee = await join(dependencies, ada, "support");
  await changeRole(dependencies, cleo, dee.id, "manager");

  await deactivate(dependencies, ada, cleo.id);

  const inList = async () => (await listStaff(dependencies, ada)).find(({ id }) => id === cleo.id);
  expect(await inList()).toMatchObject({ name: "Cleo Hart", role: "admin", isDeactivated: true });
  const { entries } = await listActivity(dependencies, ada);
  expect(entries.slice(0, 2)).toMatchObject([
    { by: "Ada Park", description: "Deactivated Cleo Hart" },
    { by: "Cleo Hart", description: expect.stringMatching(/^Changed the Role/) },
  ]);

  await reactivate(dependencies, ada, cleo.id);

  expect(await inList()).toMatchObject({ role: "admin", isDeactivated: false });
  expect((await listActivity(dependencies, ada)).entries[0]).toMatchObject({
    by: "Ada Park",
    description: "Reactivated Cleo Hart",
  });
});

test("an Admin manages everyone but Owners, and cannot make anyone an Owner", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const bo = await join(dependencies, ada, "owner");
  const admin = await join(dependencies, ada, "admin");
  const support = await join(dependencies, ada, "support");
  await deactivate(dependencies, ada, bo.id);

  const before = await listStaff(dependencies, admin);
  expect(before.map(({ role, canChange }) => [role, canChange])).toEqual(
    expect.arrayContaining([
      ["owner", false],
      ["admin", true],
      ["support", true],
    ]),
  );
  for (const attempt of [
    () => changeRole(dependencies, admin, ada.id, "support"),
    () => deactivate(dependencies, admin, ada.id),
    () => reactivate(dependencies, admin, bo.id),
    () => changeRole(dependencies, admin, support.id, "owner"),
  ]) {
    await expect(attempt()).rejects.toThrow(NotAllowedError);
  }
  expect(await listStaff(dependencies, admin)).toEqual(before);

  await changeRole(dependencies, admin, support.id, "admin");
  await deactivate(dependencies, admin, support.id);
  expect((await listStaff(dependencies, admin)).at(-1)).toMatchObject({ isDeactivated: true });
});

test.for(["manager", "support"] as const)(
  "the staff list is not for a Staff Member with the Role %s",
  async (role, { dependencies }) => {
    const ada = await setUpFernway(dependencies);
    const actor = await join(dependencies, ada, role);
    const before = await listStaff(dependencies, ada);

    for (const attempt of [
      () => listStaff(dependencies, actor),
      () => changeRole(dependencies, actor, actor.id, "admin"),
      () => deactivate(dependencies, actor, ada.id),
      () => reactivate(dependencies, actor, actor.id),
    ]) {
      await expect(attempt()).rejects.toThrow(NotAllowedError);
    }

    expect(await listStaff(dependencies, ada)).toEqual(before);
  },
);

test("the last Owner can be neither deactivated nor given another Role", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const bo = await join(dependencies, ada, "owner");
  await deactivate(dependencies, ada, bo.id);

  // Bo is an Owner too, but cannot sign in.
  for (const attempt of [
    () => deactivate(dependencies, ada, ada.id),
    () => changeRole(dependencies, ada, ada.id, "admin"),
  ]) {
    await expect(attempt()).rejects.toThrow(RefusedError);
    await expect(attempt()).rejects.toThrow(/at least one Owner/);
  }

  // A Deactivated Owner is never the last one.
  await changeRole(dependencies, ada, bo.id, "admin");
  await changeRole(dependencies, ada, bo.id, "owner");
  await reactivate(dependencies, ada, bo.id);
  await changeRole(dependencies, ada, ada.id, "support");
  expect(await listStaff(dependencies, bo)).toContainEqual(
    expect.objectContaining({ id: ada.id, role: "support" }),
  );
});

test("two Owners who leave at the same moment do not leave the Store without one", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const bo = await join(dependencies, ada, "owner");

  // Several rounds, because one could go well by luck.
  for (let round = 0; round < 10; round++) {
    const outcomes = await Promise.allSettled([
      deactivate(dependencies, ada, bo.id),
      changeRole(dependencies, bo, ada.id, "admin"),
    ]);
    const failures = outcomes.flatMap((outcome) =>
      outcome.status === "rejected" ? [outcome.reason] : [],
    );
    expect(failures).toEqual([expect.any(RefusedError)]);

    const staff = await listStaff(dependencies, ada);
    const isOwner = ({ role, isDeactivated }: (typeof staff)[number]) =>
      role === "owner" && !isDeactivated;
    expect(staff.filter(isOwner)).toHaveLength(1);
    // Whoever is still an Owner restores the other for the next round.
    if (staff.find(({ id }) => id === ada.id)?.role === "owner") {
      await reactivate(dependencies, ada, bo.id);
    } else {
      await changeRole(dependencies, bo, ada.id, "owner");
    }
  }
});

test("a change that changes nothing is not recorded", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");
  const before = await listActivity(dependencies, ada);

  await changeRole(dependencies, ada, cleo.id, "support");
  await reactivate(dependencies, ada, cleo.id);
  expect(await listActivity(dependencies, ada)).toEqual(before);

  await Promise.all([
    deactivate(dependencies, ada, cleo.id),
    deactivate(dependencies, ada, cleo.id),
  ]);
  const { entries } = await listActivity(dependencies, ada);
  expect(entries).toHaveLength(before.entries.length + 1);
});

test("an unknown Staff Member or Role is refused", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");

  for (const change of [deactivate, reactivate]) {
    await expect(change(dependencies, ada, "made-up")).rejects.toThrow(RefusedError);
  }
  await expect(changeRole(dependencies, ada, cleo.id, "boss" as never)).rejects.toThrow(ZodError);
});
