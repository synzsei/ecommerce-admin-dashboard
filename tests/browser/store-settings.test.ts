import { expect } from "@playwright/test";
import { png } from "../support/images";
import { arriveAs, test } from "../support/visitor";

/*
 * All tests share one Store. So this changes only settings that no other test looks at, and it
 * leaves out the name, which operation tests cover.
 */
test("an Admin changes the Store Settings, and the logo shows in the rail", async ({
  page,
  addStaff,
}) => {
  await arriveAs(page, await addStaff({ role: "admin" }));
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Store Settings" })
    .click();
  await expect(page.getByLabel("Store name")).toHaveValue("Fernway");
  await expect(page.getByLabel("Currency")).toHaveValue("USD");

  const salesTarget = page.getByLabel("Monthly Sales Target (USD)");
  const saveSales = page.getByRole("button", { name: "Save sales and stock settings" });
  await salesTarget.fill("0");
  await page.getByLabel("Shipping fee (USD)").fill("4.9");
  await saveSales.click();
  await expect(page.getByText("Enter a Sales Target above 0.")).toBeFocused();
  // What was typed is still there to correct.
  await expect(page.getByLabel("Shipping fee (USD)")).toHaveValue("4.9");
  await salesTarget.fill("25000");
  await saveSales.click();
  await expect(page.getByText("Saved the sales and stock settings.")).toBeFocused();
  await expect(page.getByLabel("Shipping fee (USD)")).toHaveValue("4.90");
  await page.reload();
  await expect(salesTarget).toHaveValue("25000.00");

  await page
    .getByLabel("Choose a logo")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from(png) });
  await expect(page.getByText("The logo was changed.")).toBeFocused();
  const logo = page.getByRole("banner").locator("img");
  // Only an image that was really loaded has a size of its own.
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  await page.getByRole("button", { name: "Remove logo" }).click();
  await expect(page.getByText("The logo was removed.")).toBeFocused();
  await expect(logo).toHaveCount(0);
});

test("saving a page that is out of date leaves what someone else changed since", async ({
  page,
  addStaff,
  openOnAnotherDevice,
}) => {
  const theirs = await openOnAnotherDevice();
  for (const device of [page, theirs]) {
    await arriveAs(device, await addStaff({ role: "admin" }));
    await device.goto("/settings");
  }
  const save = { name: "Save name and contact details" };
  const saved = "Saved the name and contact details.";

  await theirs.getByLabel("Phone").fill("555 0100");
  await theirs.getByRole("button", save).click();
  await expect(theirs.getByText(saved)).toBeFocused();
  await page.getByLabel("Address").fill("1 Fern Way\n10115 Berlin");
  await page.getByRole("button", save).click();
  await expect(page.getByText(saved)).toBeFocused();

  await expect(page.getByLabel("Phone")).toHaveValue("555 0100");
  await expect(page.getByLabel("Address")).toHaveValue("1 Fern Way\n10115 Berlin");
});

test("Store Settings are not for a Manager, who still sees the Store's name", async ({
  page,
  addStaff,
}) => {
  await arriveAs(page, await addStaff({ role: "manager" }));
  await expect(page.getByRole("link", { name: "Store Settings" })).toHaveCount(0);

  await page.goto("/settings");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not part of your Role");
  await expect(page.getByRole("main").getByText("Fernway", { exact: true })).toBeVisible();
});
