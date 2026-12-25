import { eq } from "drizzle-orm";
import { expect } from "vitest";
import { listActivity, listActivityPeople } from "@/operations/activity";
import {
  createCategory,
  deleteCategory,
  listCategories,
  renameCategory,
} from "@/operations/categories";
import { changeDefaultAppearance, getDefaultAppearance } from "@/operations/default-appearance";
import type { Dependencies } from "@/operations/dependencies";
import {
  acceptInvitation,
  inviteStaffMember,
  listInvitations,
  resendInvitation,
  revokeInvitation,
} from "@/operations/invitations";
import { changeThreshold, listStock, recordMovement } from "@/operations/inventory";
import { NotAllowedError } from "@/operations/permissions";
import { RefusedError } from "@/operations/refused-error";
import type { StaffMember } from "@/operations/staff-member";
import { changeRole, deactivate, listStaff, reactivate } from "@/operations/staff";
import { changeStoreSettings, getStoreSettings } from "@/operations/store-settings";
import { activity } from "@/server/db/schema";
import { test } from "../support/operations";
import { addProduct, join, readToken, setUpFernway } from "../support/store";

/** Every entry as "who: what", the latest first. */
async function readLog(
  dependencies: Dependencies,
  actor: StaffMember,
  filter?: Parameters<typeof listActivity>[2],
) {
  const { entries } = await listActivity(dependencies, actor, filter);
  return entries.map(({ by, description }) => `${by}: ${description}`);
}

test("everything that happens to an Invitation is recorded", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const idOf = async (email: string) =>
    (await listInvitations(dependencies, ada)).find((invitation) => invitation.email === email)!.id;

  await inviteStaffMember(dependencies, ada, { email: "bo@fernway.test", role: "support" });
  await revokeInvitation(dependencies, ada, await idOf("bo@fernway.test"));
  await inviteStaffMember(dependencies, ada, { email: "cleo@fernway.test", role: "manager" });
  await resendInvitation(dependencies, ada, await idOf("cleo@fernway.test"));
  await acceptInvitation(dependencies, {
    token: readToken(dependencies, "cleo@fernway.test"),
    name: "Cleo Hart",
    password: "a long password",
  });

  expect(await readLog(dependencies, ada)).toEqual([
    "Cleo Hart: Accepted an Invitation and joined as Manager",
    "Ada Park: Resent the Invitation to cleo@fernway.test",
    "Ada Park: Invited cleo@fernway.test to join as Manager",
    "Ada Park: Revoked the Invitation to bo@fernway.test",
    "Ada Park: Invited bo@fernway.test to join as Support",
  ]);
});

test("a new look for new staff is recorded, unless it is the look they already had", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  await changeDefaultAppearance(dependencies, ada, { preset: "lime", radius: "extra-round" });
  expect(await readLog(dependencies, ada)).toEqual([]);

  await changeDefaultAppearance(dependencies, ada, { preset: "violet", radius: "extra-round" });
  await changeDefaultAppearance(dependencies, ada, { preset: "violet", radius: "square" });
  expect(await readLog(dependencies, ada)).toEqual([
    "Ada Park: Changed the look for new staff to Violet with Square corners",
    "Ada Park: Changed the look for new staff to Violet with Extra round corners",
  ]);
});

test("each changed setting is recorded with what it was before", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);

  await changeStoreSettings(dependencies, ada, {
    name: "Fernway Home",
    email: "hello@fernway.test",
    phone: "555 0100",
    taxRate: "8.875",
    shippingFee: "4.9",
    lowStockThreshold: "12",
  });
  expect(await readLog(dependencies, ada)).toEqual([
    "Ada Park: Changed the low-stock threshold from 5 to 12",
    "Ada Park: Changed the shipping fee from $0.00 to $4.90",
    "Ada Park: Changed the tax rate from 0% to 8.875%",
    "Ada Park: Set the Store's phone number to 555 0100",
    "Ada Park: Set the Store's email address to hello@fernway.test",
    "Ada Park: Changed the Store's name from Fernway to Fernway Home",
  ]);

  await changeStoreSettings(dependencies, ada, {
    phone: "",
    address: "1 Fern Way",
    currency: "EUR",
    timeZone: "America/New_York",
    // The same as before, so there is nothing to record.
    taxRate: "8.875",
    shippingFee: "5",
    salesTarget: "25000",
  });
  const latest = (await readLog(dependencies, ada)).slice(0, -6);
  expect(latest).toEqual([
    "Ada Park: Changed the Sales Target from $10,000.00 to €25,000.00",
    "Ada Park: Changed the shipping fee from $4.90 to €5.00",
    "Ada Park: Changed the time zone from UTC to America/New York",
    "Ada Park: Changed the currency from USD to EUR",
    "Ada Park: Set the Store's address to 1 Fern Way",
    "Ada Park: Removed the Store's phone number, which was 555 0100",
  ]);
});

test("a new currency is one change, though amounts are then shown in it", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  await changeStoreSettings(dependencies, ada, { currency: "GBP" });

  expect(await readLog(dependencies, ada)).toEqual([
    "Ada Park: Changed the currency from USD to GBP",
  ]);
});

test("saving Store Settings without changing any records nothing", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);

  await changeStoreSettings(dependencies, ada, { name: "Fernway", phone: "", currency: "USD" });
  await changeStoreSettings(dependencies, ada, {});

  expect(await readLog(dependencies, ada)).toEqual([]);
});

test("a change that cannot be recorded is not made", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");
  const dee = await join(dependencies, ada, "manager");
  await deactivate(dependencies, ada, dee.id);
  await inviteStaffMember(dependencies, ada, { email: "bo@fernway.test", role: "support" });
  const [{ id: invitationId } = { id: "" }] = await listInvitations(dependencies, ada);
  await createCategory(dependencies, ada, "Rugs");
  const { id: categoryId } = (await listCategories(dependencies, ada)).rows[0]!;
  const readAll = async () => ({
    staff: await listStaff(dependencies, ada),
    invitations: await listInvitations(dependencies, ada),
    look: await getDefaultAppearance(dependencies, ada),
    settings: await getStoreSettings(dependencies, ada),
    categories: await listCategories(dependencies, ada),
    log: await readLog(dependencies, ada),
  });
  const before = await readAll();
  // An entry needs a Staff Member who exists.
  const nobody = { ...ada, id: "nobody" };

  for (const attempt of [
    () => changeRole(dependencies, nobody, cleo.id, "admin"),
    () => deactivate(dependencies, nobody, cleo.id),
    () => reactivate(dependencies, nobody, dee.id),
    () => revokeInvitation(dependencies, nobody, invitationId),
    () => resendInvitation(dependencies, nobody, invitationId),
    () => changeDefaultAppearance(dependencies, nobody, { preset: "rose", radius: "square" }),
    () => changeStoreSettings(dependencies, nobody, { taxRate: "20" }),
    () => createCategory(dependencies, nobody, "Lighting"),
    () => renameCategory(dependencies, nobody, categoryId, "Lighting"),
    () => deleteCategory(dependencies, nobody, categoryId),
  ]) {
    await expect(attempt()).rejects.toThrow();
  }

  expect(await readAll()).toEqual(before);
});

test("whoever loses their access or Role while making a change does not get to finish it", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  // As their request found them, before Ada's change.
  const bo = await join(dependencies, ada, "owner");
  const cleo = await join(dependencies, ada, "support");
  await inviteStaffMember(dependencies, ada, { email: "dee@fernway.test", role: "support" });
  const [{ id: invitationId } = { id: "" }] = await listInvitations(dependencies, ada);
  await createCategory(dependencies, ada, "Rugs");
  const { id: categoryId } = (await listCategories(dependencies, ada)).rows[0]!;
  await addProduct(dependencies, ada, { name: "Wool rug", categoryId });
  const { id: variantId } = (await listStock(dependencies, ada)).rows[0]!;
  const readAll = async () => ({
    staff: await listStaff(dependencies, ada),
    invitations: await listInvitations(dependencies, ada),
    look: await getDefaultAppearance(dependencies, ada),
    settings: await getStoreSettings(dependencies, ada),
    categories: await listCategories(dependencies, ada),
    stock: await listStock(dependencies, ada),
    log: await readLog(dependencies, ada),
    emails: dependencies.email.messages.length,
  });

  for (const loseAccess of [
    () => changeRole(dependencies, ada, bo.id, "admin"),
    () => deactivate(dependencies, ada, bo.id),
  ]) {
    await loseAccess();
    const before = await readAll();
    for (const attempt of [
      () => changeRole(dependencies, bo, bo.id, "owner"),
      () => changeRole(dependencies, bo, ada.id, "support"),
      () => reactivate(dependencies, bo, bo.id),
      () => deactivate(dependencies, bo, cleo.id),
      () => inviteStaffMember(dependencies, bo, { email: "bo-2@fernway.test", role: "owner" }),
      () => resendInvitation(dependencies, bo, invitationId),
      () => revokeInvitation(dependencies, bo, invitationId),
      () => changeDefaultAppearance(dependencies, bo, { preset: "rose", radius: "square" }),
      () => changeStoreSettings(dependencies, bo, { taxRate: "20" }),
      () => createCategory(dependencies, bo, "Lighting"),
      () => renameCategory(dependencies, bo, categoryId, "Lighting"),
      () => deleteCategory(dependencies, bo, categoryId),
      () => recordMovement(dependencies, bo, variantId, { kind: "restock", quantity: "1" }),
      () => changeThreshold(dependencies, bo, variantId, { lowStockThreshold: "1" }),
    ]) {
      // Reactivating someone who is not Deactivated changes nothing, so there is nothing to refuse.
      const outcome = await attempt().catch((error: unknown) => error);
      if (outcome !== undefined) expect(outcome).toBeInstanceOf(RefusedError);
      expect(await readAll()).toEqual(before);
    }
  }
});

test("an Invitation whose email cannot be sent is not recorded", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const offline = {
    ...dependencies,
    email: { send: () => Promise.reject(new Error("No email today.")) },
  };

  await expect(
    inviteStaffMember(offline, ada, { email: "bo@fernway.test", role: "support" }),
  ).rejects.toThrow("No email today.");

  expect(await readLog(dependencies, ada)).toEqual([]);
});

test("the Activity Log can be narrowed by Staff Member and by day", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "admin");
  const inviteAt = async (moment: string, actor: StaffMember, name: string) => {
    dependencies.clock.set(new Date(moment));
    const email = `${name}@fernway.test`;
    await inviteStaffMember(dependencies, actor, { email, role: "support" });
  };
  await inviteAt("2026-04-01T23:59:59Z", ada, "first");
  await inviteAt("2026-04-02T00:00:00Z", cleo, "second");
  await inviteAt("2026-04-03T23:59:59.999Z", ada, "third");
  await inviteAt("2026-04-04T00:00:00Z", ada, "fourth");
  const found = async (filter: Parameters<typeof listActivity>[2]) => {
    const log = await readLog(dependencies, ada, filter);
    return log.map((entry) => /Invited (\w+)@/.exec(entry)?.[1]);
  };

  expect(await found({ from: "2026-04-01" })).toEqual(["fourth", "third", "second", "first"]);
  expect(await found({ from: "2026-04-02", to: "2026-04-03" })).toEqual(["third", "second"]);
  expect(await found({ from: "2026-04-03", to: "2026-04-03" })).toEqual(["third"]);
  expect(await found({ from: "2026-04-01", staffMemberId: cleo.id })).toEqual(["second"]);
  expect(await found({ from: "2026-04-05" })).toEqual([]);
});

test("a day of the Activity Log begins and ends in the Store's time zone", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await changeStoreSettings(dependencies, ada, { timeZone: "America/New_York" });
  const inviteAt = async (moment: string, name: string) => {
    dependencies.clock.set(new Date(moment));
    const email = `${name}@fernway.test`;
    await inviteStaffMember(dependencies, ada, { email, role: "support" });
  };
  // Clocks there go from 5 to 4 hours behind UTC on 8 March 2026, which so lasts 23 hours.
  await inviteAt("2026-03-08T04:59:59Z", "before");
  await inviteAt("2026-03-08T05:00:00Z", "first");
  await inviteAt("2026-03-09T03:59:59Z", "last");
  await inviteAt("2026-03-09T04:00:00Z", "after");

  const log = await readLog(dependencies, ada, { from: "2026-03-08", to: "2026-03-08" });

  expect(log.map((entry) => /Invited (\w+)@/.exec(entry)?.[1])).toEqual(["last", "first"]);
});

test("the Activity Log can be narrowed to anyone, also once they are Deactivated", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");
  await deactivate(dependencies, ada, cleo.id);

  expect(await listActivityPeople(dependencies, ada)).toEqual([
    { id: ada.id, name: "Ada Park", email: "ada@fernway.test" },
    { id: cleo.id, name: "Cleo Hart", email: "support@fernway.test" },
  ]);
  expect(await readLog(dependencies, ada, { staffMemberId: cleo.id })).toEqual([
    "Cleo Hart: Accepted an Invitation and joined as Support",
  ]);
});

test("the Activity Log is read 25 entries at a time", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  for (let number = 1; number <= 26; number++) {
    const email = `guest-${number}@fernway.test`;
    await inviteStaffMember(dependencies, ada, { email, role: "support" });
  }

  const first = await listActivity(dependencies, ada);
  expect(first.entries).toHaveLength(25);
  expect(first.entries[0]?.description).toContain("guest-26@");
  expect(first.hasOlder).toBe(true);

  const second = await listActivity(dependencies, ada, { page: 2 });
  expect(second.entries.map(({ description }) => description)).toEqual([
    "Invited guest-1@fernway.test to join as Support",
  ]);
  expect(second.hasOlder).toBe(false);
});

test("only Owners and Admins see the Activity Log", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const admin = await join(dependencies, ada, "admin");
  expect(await readLog(dependencies, admin)).toHaveLength(2);

  for (const role of ["manager", "support"] as const) {
    const actor = await join(dependencies, ada, role);
    await expect(listActivity(dependencies, actor)).rejects.toThrow(NotAllowedError);
    await expect(listActivityPeople(dependencies, actor)).rejects.toThrow(NotAllowedError);
  }
});

// The one test that goes past operations, because none of them offers this.
test("the database refuses to change or delete an entry", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "admin");
  const before = await listActivity(dependencies, ada);
  const { db } = dependencies;
  const [{ id } = { id: 0 }] = before.entries;

  await expect(
    db.update(activity).set({ staffMemberId: cleo.id }).where(eq(activity.id, id)),
  ).rejects.toThrow();
  await expect(db.delete(activity).where(eq(activity.id, id))).rejects.toThrow();

  expect(await listActivity(dependencies, ada)).toEqual(before);
});
