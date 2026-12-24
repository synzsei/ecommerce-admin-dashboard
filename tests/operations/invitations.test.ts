import { expect } from "vitest";
import { ZodError } from "zod";
import type { Dependencies } from "@/operations/dependencies";
import {
  acceptInvitation,
  findInvitation,
  inviteStaffMember,
  listInvitations,
  resendInvitation,
  revokeInvitation,
} from "@/operations/invitations";
import { NotAllowedError } from "@/operations/permissions";
import { RefusedError } from "@/operations/refused-error";
import type { Role } from "@/operations/roles";
import type { StaffMember } from "@/operations/staff-member";
import { test } from "../support/operations";
import { join, readToken, setUpFernway } from "../support/store";

const cleosEmail = "cleo@fernway.test";
const cleo = { name: "Cleo Hart", password: "a long password" };

test("an invited person follows the link and becomes a Staff Member with the chosen Role", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  await inviteStaffMember(dependencies, ada, { email: " Cleo@Fernway.test ", role: "manager" });

  expect(dependencies.email.messages).toHaveLength(1);
  expect(dependencies.email.messages[0]).toMatchObject({
    to: cleosEmail,
    subject: "Ada Park invites you to join Fernway",
    text: expect.stringContaining("https://dashboard.test/invitation/"),
  });
  const token = readToken(dependencies, cleosEmail);
  expect(await findInvitation(dependencies, token)).toEqual({
    isOpen: true,
    email: cleosEmail,
    role: "manager",
    storeName: "Fernway",
  });
  expect(await acceptInvitation(dependencies, { token, ...cleo })).toMatchObject({
    name: "Cleo Hart",
    email: cleosEmail,
    role: "manager",
  });
});

/** The id of the newest Invitation to this address. */
async function idOf(dependencies: Dependencies, actor: StaffMember, email: string) {
  const invitations = await listInvitations(dependencies, actor);
  const found = invitations.find((invitation) => invitation.email === email);
  if (!found) throw new Error(`Expected an Invitation to ${email} in the list`);
  return found.id;
}

async function expectClosed(dependencies: Dependencies, token: string, reason: RegExp) {
  expect(await findInvitation(dependencies, token)).toEqual({
    isOpen: false,
    reason: expect.stringMatching(reason),
  });
  const accepting = acceptInvitation(dependencies, { token, ...cleo });
  await expect(accepting).rejects.toThrow(RefusedError);
  await expect(accepting).rejects.toThrow(reason);
}

test("an Invitation works until 7 days have passed", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(new Date("2026-03-10T09:00:00Z"));
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "support" });
  const token = readToken(dependencies, cleosEmail);

  dependencies.clock.set(new Date("2026-03-17T09:00:00Z"));
  await expectClosed(dependencies, token, /expired/);

  dependencies.clock.set(new Date("2026-03-17T08:59:59Z"));
  expect(await acceptInvitation(dependencies, { token, ...cleo })).toMatchObject({
    role: "support",
  });
});

test("an Invitation works only once", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "support" });
  const token = readToken(dependencies, cleosEmail);

  await acceptInvitation(dependencies, { token, ...cleo });

  await expectClosed(dependencies, token, /already been used/);
});

test("accepting twice at the same moment adds one Staff Member", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "support" });
  const token = readToken(dependencies, cleosEmail);

  const outcomes = await Promise.allSettled([
    acceptInvitation(dependencies, { token, ...cleo }),
    acceptInvitation(dependencies, { token, ...cleo }),
  ]);

  const failures = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
  expect(failures).toEqual([expect.any(RefusedError)]);
});

test("a revoked Invitation stops working", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "support" });
  const token = readToken(dependencies, cleosEmail);

  await revokeInvitation(dependencies, ada, await idOf(dependencies, ada, cleosEmail));

  await expectClosed(dependencies, token, /revoked/);
});

test("a link that was never sent does not work", async ({ dependencies }) => {
  await setUpFernway(dependencies);

  await expectClosed(dependencies, "made-up", /not a link we know/);
});

test.for([
  { problem: "a blank name", input: { ...cleo, name: " " } },
  { problem: "a password under 8 characters", input: { ...cleo, password: "1234567" } },
])("accepting refuses $problem and can then be retried", async ({ input }, { dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "support" });
  const token = readToken(dependencies, cleosEmail);

  await expect(acceptInvitation(dependencies, { token, ...input })).rejects.toThrow(ZodError);

  expect(await acceptInvitation(dependencies, { token, ...cleo })).toMatchObject({
    email: cleosEmail,
  });
});

test("Invitations are listed with how they stand, the one sent last first", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  for (const [day, name] of ["expired", "revoked", "accepted", "pending"].entries()) {
    dependencies.clock.set(new Date(Date.UTC(2026, 2, 1 + day * 2)));
    await inviteStaffMember(dependencies, ada, { email: `${name}@fernway.test`, role: "manager" });
  }
  await revokeInvitation(dependencies, ada, await idOf(dependencies, ada, "revoked@fernway.test"));
  const token = readToken(dependencies, "accepted@fernway.test");
  await acceptInvitation(dependencies, { token, ...cleo });

  dependencies.clock.set(new Date("2026-03-08T12:00:00Z"));
  const invitations = await listInvitations(dependencies, ada);

  expect(invitations.map(({ email, status, canChange }) => [email, status, canChange])).toEqual([
    ["pending@fernway.test", "pending", true],
    ["accepted@fernway.test", "accepted", false],
    ["revoked@fernway.test", "revoked", false],
    ["expired@fernway.test", "expired", true],
  ]);
  expect(invitations[0]).toMatchObject({
    role: "manager",
    invitedBy: "Ada Park",
    expiresAt: new Date("2026-03-14T00:00:00Z"),
  });
});

test("resending gives an Invitation, even an expired one, a new link and 7 more days", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(new Date("2026-03-10T09:00:00Z"));
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "manager" });
  const lost = readToken(dependencies, cleosEmail);
  dependencies.clock.set(new Date("2026-03-20T09:00:00Z"));

  await resendInvitation(dependencies, ada, await idOf(dependencies, ada, cleosEmail));

  expect(dependencies.email.messages).toHaveLength(2);
  await expectClosed(dependencies, lost, /a newer email may have replaced it/);
  dependencies.clock.set(new Date("2026-03-27T08:59:59Z"));
  const token = readToken(dependencies, cleosEmail);
  expect(await acceptInvitation(dependencies, { token, ...cleo })).toMatchObject({
    role: "manager",
  });
});

test("an Invitation that was used or revoked can be neither resent nor revoked", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await join(dependencies, ada, "support");
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "support" });
  const used = await idOf(dependencies, ada, "support@fernway.test");
  const revoked = await idOf(dependencies, ada, cleosEmail);
  await revokeInvitation(dependencies, ada, revoked);
  const before = await listInvitations(dependencies, ada);

  for (const change of [resendInvitation, revokeInvitation]) {
    await expect(change(dependencies, ada, used)).rejects.toThrow(/already been used/);
    await expect(change(dependencies, ada, revoked)).rejects.toThrow(/was revoked/);
    await expect(change(dependencies, ada, "made-up")).rejects.toThrow(RefusedError);
  }

  expect(await listInvitations(dependencies, ada)).toEqual(before);
  expect(dependencies.email.messages).toHaveLength(2);
});

test("an Admin can invite anyone but an Owner, and cannot touch an Owner's Invitation", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const admin = await join(dependencies, ada, "admin");
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "owner" });
  const id = await idOf(dependencies, ada, cleosEmail);

  for (const role of ["admin", "manager", "support"] as const) {
    await inviteStaffMember(dependencies, admin, { email: `${role}-2@fernway.test`, role });
  }
  await expect(
    inviteStaffMember(dependencies, admin, { email: "owner-2@fernway.test", role: "owner" }),
  ).rejects.toThrow(NotAllowedError);
  await expect(resendInvitation(dependencies, admin, id)).rejects.toThrow(NotAllowedError);
  await expect(revokeInvitation(dependencies, admin, id)).rejects.toThrow(NotAllowedError);

  const invitations = await listInvitations(dependencies, admin);
  expect(invitations.map(({ email }) => email)).not.toContain("owner-2@fernway.test");
  expect(invitations).toContainEqual(
    expect.objectContaining({ id, status: "pending", canChange: false }),
  );
  await expect(
    inviteStaffMember(dependencies, admin, { email: cleosEmail, role: "support" }),
  ).rejects.toThrow(/Ask an Owner to revoke it/);
});

test.for(["manager", "support"] as const)(
  "Invitations are not for a Staff Member with the Role %s",
  async (role, { dependencies }) => {
    const ada = await setUpFernway(dependencies);
    const actor = await join(dependencies, ada, role);
    await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "support" });
    const id = await idOf(dependencies, ada, cleosEmail);
    const before = await listInvitations(dependencies, ada);

    for (const attempt of [
      () => inviteStaffMember(dependencies, actor, { email: "bo@fernway.test", role: "support" }),
      () => listInvitations(dependencies, actor),
      () => resendInvitation(dependencies, actor, id),
      () => revokeInvitation(dependencies, actor, id),
    ]) {
      await expect(attempt()).rejects.toThrow(NotAllowedError);
    }

    expect(await listInvitations(dependencies, ada)).toEqual(before);
  },
);

test("a Staff Member's email address cannot be invited, however it is written", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  const inviting = inviteStaffMember(dependencies, ada, {
    email: "ADA@fernway.test",
    role: "support",
  });

  await expect(inviting).rejects.toThrow(RefusedError);
  await expect(inviting).rejects.toThrow(/already belongs to a Staff Member/);
  expect(dependencies.email.messages).toEqual([]);
});

test("an address has one Invitation at a time, until it is revoked", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const invite = (role: Role) => inviteStaffMember(dependencies, ada, { email: cleosEmail, role });

  const outcomes = await Promise.allSettled([invite("support"), invite("support")]);
  expect(outcomes.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
  await expect(invite("manager")).rejects.toThrow(RefusedError);
  await expect(invite("manager")).rejects.toThrow(/already has an Invitation/);
  expect(dependencies.email.messages).toHaveLength(1);

  await revokeInvitation(dependencies, ada, await idOf(dependencies, ada, cleosEmail));
  await invite("manager");
  const token = readToken(dependencies, cleosEmail);
  expect(await findInvitation(dependencies, token)).toMatchObject({ role: "manager" });
});

test("someone who is just joining cannot be invited again", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "support" });
  const token = readToken(dependencies, cleosEmail);

  const [accepting, inviting] = await Promise.allSettled([
    acceptInvitation(dependencies, { token, ...cleo }),
    inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "manager" }),
  ]);

  expect(accepting.status).toBe("fulfilled");
  expect(inviting).toMatchObject({ status: "rejected", reason: expect.any(RefusedError) });
  expect(dependencies.email.messages).toHaveLength(1);
});

test("an Invitation whose email cannot be sent is not kept", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await inviteStaffMember(dependencies, ada, { email: cleosEmail, role: "support" });
  const token = readToken(dependencies, cleosEmail);
  const id = await idOf(dependencies, ada, cleosEmail);
  const offline = {
    ...dependencies,
    email: { send: () => Promise.reject(new Error("No email today.")) },
  };

  await expect(
    inviteStaffMember(offline, ada, { email: "bo@fernway.test", role: "support" }),
  ).rejects.toThrow("No email today.");
  await expect(resendInvitation(offline, ada, id)).rejects.toThrow("No email today.");

  expect(await listInvitations(dependencies, ada)).toHaveLength(1);
  expect(await findInvitation(dependencies, token)).toMatchObject({ isOpen: true });
});

test("a malformed email address cannot be invited", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);

  await expect(
    inviteStaffMember(dependencies, ada, { email: "cleo", role: "support" }),
  ).rejects.toThrow(ZodError);

  expect(await listInvitations(dependencies, ada)).toEqual([]);
});
