import { expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { owner } from "../support/people";
import { arriveAs, test } from "../support/visitor";

test("an invited person joins, arrives signed in, and is refused a page", async ({
  page,
  openOnAnotherDevice,
  invite,
}) => {
  const { email, path } = await invite("support");
  const password = "a password of my own";

  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Join Fernway");
  await expect(page.getByText("Support", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await page.getByLabel("Your name").fill("Dee Okafor");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Join Fernway" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Dee Okafor" })).toBeVisible();
  const main = page.getByRole("navigation", { name: "Main" });
  await expect(main.getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Staff" })).toHaveCount(0);

  await page.goto("/staff");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not part of your Role");
  await expect(page.getByText("Support cannot open this page")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveCount(0);

  const elsewhere = await openOnAnotherDevice();
  await arriveAs(elsewhere, { name: "Dee Okafor", email, password });
  await elsewhere.goto(path);
  await expect(elsewhere.getByText("This Invitation has already been used.")).toBeVisible();
  await expect(elsewhere.getByRole("button", { name: "Join Fernway" })).toHaveCount(0);
});

test("an Owner invites someone, resends the Invitation and revokes it", async ({
  page,
  addStaff,
}) => {
  const email = `bo-${randomUUID()}@fernway.test`;
  await arriveAs(page, await addStaff());
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Staff" }).click();

  await page.getByLabel("Email").fill(owner.email);
  await page.getByRole("button", { name: "Send Invitation" }).click();
  await expect(page.getByText("already belongs to a Staff Member")).toBeVisible();

  await page.getByLabel("Email").fill(email);
  await page.getByRole("radio", { name: "Manager" }).check();
  await page.getByRole("button", { name: "Send Invitation" }).click();
  await expect(page.getByText(`Sent to ${email}.`)).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: email });
  await expect(row).toContainText("Manager");
  await expect(row).toContainText("7 days left");
  await expect(row).toContainText("Pending");

  await row.getByRole("button", { name: "Resend" }).click();
  await expect(page.getByText(`A new link was sent to ${email}.`)).toBeFocused();

  await row.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByText(`The Invitation to ${email} was revoked.`)).toBeFocused();
  await expect(row).toContainText("Revoked");
  await expect(row.getByRole("button")).toHaveCount(0);
});

test("the Role on screen is the Role that is sent, also after a refusal", async ({
  page,
  addStaff,
}) => {
  await arriveAs(page, await addStaff());
  await page.goto("/staff");
  const inviteAs = async (email: string) => {
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send Invitation" }).click();
  };
  const first = `first-${randomUUID()}@fernway.test`;
  const second = `second-${randomUUID()}@fernway.test`;

  await page.getByRole("radio", { name: "Admin" }).check();
  await inviteAs(owner.email);
  await expect(page.getByText("already belongs to a Staff Member")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(owner.email);
  await expect(page.getByRole("radio", { name: "Admin" })).toBeChecked();
  await inviteAs(first);
  await expect(page.getByRole("listitem").filter({ hasText: first })).toContainText("Admin,");

  // Starts over with the Role that may do least.
  await expect(page.getByRole("radio", { name: "Support" })).toBeChecked();
  await inviteAs(second);
  await expect(page.getByRole("listitem").filter({ hasText: second })).toContainText("Support,");
});

test("whoever joined but could not be signed in is told to do so themselves", async ({
  page,
  invite,
}) => {
  const { path } = await invite("support");
  await page.route("**/api/auth/sign-in/email", (route) => route.abort());
  await page.goto(path);
  await page.getByLabel("Your name").fill("Dee Okafor");
  await page.getByLabel("Password").fill("a password of my own");
  await page.getByRole("button", { name: "Join Fernway" }).click();

  await expect(page.getByText("You have joined Fernway.")).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/sign-in");
});

test("an Admin is not offered to invite an Owner", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff({ role: "admin" }));

  await page.goto("/staff");

  await expect(page.getByRole("radio", { name: "Support" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Owner" })).toHaveCount(0);
});

test("anyone can see what each Role can do", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff({ role: "support" }));

  await page.getByRole("link", { name: "Roles" }).click();

  await expect(page).toHaveURL("/roles");
  await expect(page.getByText("Your Role is Support")).toBeVisible();
  const answers = async (permission: string) => {
    const row = page.getByRole("row").filter({ hasText: permission });
    return row.getByRole("cell").allInnerTexts();
  };
  // In the order Owner, Admin, Manager, Support.
  expect(await answers("Refund Orders")).toEqual(["Yes", "Yes", "Yes", "No"]);
  expect(await answers("Invite and manage Owners")).toEqual(["Yes", "No", "No", "No"]);
});
