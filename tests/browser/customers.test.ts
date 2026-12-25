import { expect, type Page } from "@playwright/test";
import { arriveAs, test } from "../support/visitor";

const names = (page: Page) => page.getByRole("rowheader");
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const openCustomers = (page: Page) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();

async function search(page: Page, text: string) {
  await page.getByLabel("Search by name, email or phone").fill(text);
  await page.getByRole("button", { name: "Show" }).click();
}

test("a Manager creates a Customer, finds them and changes them", async ({
  page,
  addStaff,
  addCustomer,
}) => {
  test.slow();
  const existing = await addCustomer();
  const name = existing.name.replace("Reyes", "Lund");
  const email = `new-${existing.email}`;
  await arriveAs(page, await addStaff({ role: "manager" }));
  await openCustomers(page);
  await page.getByRole("link", { name: "Create a Customer" }).click();
  await expect(heading(page)).toHaveText("A new Customer");

  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Address").fill("2 Fern Way\nPortland");
  await page.getByRole("button", { name: "Create Customer" }).click();
  await expect(page.getByText("Enter an email address or a phone number.")).toBeFocused();
  // What was typed is still there.
  await expect(page.getByLabel("Name")).toHaveValue(name);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Create Customer" }).click();

  await expect(heading(page)).toHaveText(name);
  await expect(page).toHaveTitle(name);
  await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
  await page.getByLabel("Phone").fill("555 0100");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Saved the details.")).toBeFocused();

  await openCustomers(page);
  await search(page, email.toUpperCase());
  await expect(names(page)).toHaveText([name]);
  await expect(page.getByRole("cell")).toHaveText([`Email${email}`, "Phone555 0100"]);
  await names(page).getByRole("link").click();
  await expect(page.getByLabel("Address")).toHaveValue("2 Fern Way\nPortland");
});

test("an email address that is taken leads to the Customer who has it", async ({
  page,
  addStaff,
  addCustomer,
}) => {
  const [first, second] = [await addCustomer(), await addCustomer()];
  await arriveAs(page, await addStaff({ role: "manager" }));

  await page.goto("/customers/new");
  await page.getByLabel("Name").fill("Someone else");
  await page.getByLabel("Email").fill(first.email.toUpperCase());
  await page.getByRole("button", { name: "Create Customer" }).click();
  await expect(page.getByText(`${first.name} already has this email address.`)).toBeVisible();
  // The message has the focus, so the link is the next stop.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: `Open ${first.name}` })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText(first.name);

  await page.getByLabel("Email").fill(second.email);
  await page.getByRole("button", { name: "Save details" }).click();
  await page.getByRole("link", { name: `Open ${second.name}` }).click();
  await expect(heading(page)).toHaveText(second.name);
});

test("Support looks a Customer up without a way to change them", async ({
  page,
  addStaff,
  addCustomer,
}) => {
  const { name, email } = await addCustomer();
  await arriveAs(page, await addStaff({ role: "support" }));
  await openCustomers(page);
  await expect(page.getByRole("link", { name: "Create a Customer" })).toHaveCount(0);

  await search(page, email);
  await page.getByRole("link", { name }).click();

  await expect(heading(page)).toHaveText(name);
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("1 Fern Way")).toBeVisible();
  // Besides the days that their Orders can be filtered by.
  await expect(
    page.locator("input:not([type=date]), textarea").filter({ visible: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save details" })).toHaveCount(0);

  await page.goto("/customers/new");
  await expect(heading(page)).toHaveText("Not part of your Role");
});
