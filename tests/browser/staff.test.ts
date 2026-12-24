import { expect, type Page } from "@playwright/test";
import { arriveAs, signIn, test } from "../support/visitor";

const inRail = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });

test("a Deactivated Staff Member is signed out everywhere until reactivated, and it is recorded", async ({
  page,
  openOnAnotherDevice,
  addStaff,
}) => {
  test.slow();
  const leaver = await addStaff({ role: "support" });
  const devices = [await openOnAnotherDevice(), await openOnAnotherDevice()];
  for (const device of devices) await arriveAs(device, leaver);
  const admin = await addStaff({ role: "admin" });
  await arriveAs(page, admin);
  await inRail(page, "Staff").click();
  const row = page.getByRole("listitem").filter({ hasText: leaver.email });
  const manage = async (choice: string) => {
    await row.getByRole("button", { name: "Manage Cleo Hart" }).click();
    await page.getByRole("menuitem", { name: choice }).click();
  };

  await manage("Deactivate");
  await expect(page.getByText("Cleo Hart was signed out and can no longer sign in.")).toBeFocused();
  await expect(row).toContainText("Deactivated");
  for (const device of devices) {
    await device.goto("/profile");
    await expect(device).toHaveURL("/sign-in");
  }
  const [device] = devices;
  await signIn(device!, leaver);
  await expect(device!.getByText("You no longer have access.")).toBeVisible();
  await device!.goto("/");
  await expect(device!).toHaveURL("/sign-in");

  await manage("Reactivate");
  await expect(page.getByText("Cleo Hart can sign in again.")).toBeFocused();
  await expect(row).not.toContainText("Deactivated");
  await arriveAs(device!, leaver);

  await inRail(page, "Activity Log").click();
  await page.getByLabel("Staff Member").selectOption({ label: `Cleo Hart (${admin.email})` });
  await page.getByRole("button", { name: "Show" }).click();
  const entries = page.getByRole("main").getByRole("listitem");
  await expect(entries).toHaveCount(2);
  await expect(entries.nth(0)).toContainText("Reactivated Cleo Hart");
  await expect(entries.nth(1)).toContainText("Deactivated Cleo Hart");

  // The link holds what the log is narrowed to.
  await page.reload();
  await expect(entries).toHaveCount(2);
  await page.getByLabel("To", { exact: true }).fill("2020-01-01");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByText("Nothing matches.")).toBeVisible();
  await page.getByRole("link", { name: "Show everything" }).click();
  await expect(page).toHaveURL("/activity");
  await expect(page.getByLabel("To", { exact: true })).toHaveValue("");
  await expect(page.getByText("Nothing matches.")).toHaveCount(0);
});

test("a new Role applies from the next click", async ({ page, openOnAnotherDevice, addStaff }) => {
  const person = await addStaff({ role: "support" });
  const theirs = await openOnAnotherDevice();
  await arriveAs(theirs, person);
  await expect(inRail(theirs, "Staff")).toHaveCount(0);
  await arriveAs(page, await addStaff());
  await page.goto("/staff");
  const row = page.getByRole("listitem").filter({ hasText: person.email });

  await row.getByRole("button", { name: "Manage Cleo Hart" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Support" })).toBeChecked();
  await page.getByRole("menuitemradio", { name: "Admin" }).click();

  await expect(page.getByText("Cleo Hart now has the Role Admin.")).toBeFocused();
  await expect(row).toContainText("Admin");
  await theirs.reload();
  await expect(inRail(theirs, "Staff")).toBeVisible();
});

test("an Admin cannot manage an Owner, nor make anyone one", async ({ page, addStaff }) => {
  const anOwner = await addStaff();
  const colleague = await addStaff({ role: "support" });
  await arriveAs(page, await addStaff({ role: "admin" }));
  await page.goto("/staff");
  const rowOf = ({ email }: { email: string }) =>
    page.getByRole("listitem").filter({ hasText: email });

  await expect(rowOf(anOwner)).toContainText("Owner");
  await expect(rowOf(anOwner).getByRole("button")).toHaveCount(0);
  await rowOf(colleague).getByRole("button").click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["Admin", "Manager", "Support"]);
});

test("the Activity Log is not for a Manager", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff({ role: "manager" }));
  await expect(inRail(page, "Activity Log")).toHaveCount(0);

  await page.goto("/activity");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not part of your Role");
});

test("a link to the Activity Log that makes no sense still opens it", async ({
  page,
  addStaff,
}) => {
  await arriveAs(page, await addStaff());

  await page.goto("/activity?from=0000-01-01&to=soon&page=-1&by=&by=x");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who changed what, and when");
});
