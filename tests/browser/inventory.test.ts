import { expect, type Page } from "@playwright/test";
import { arriveAs, test } from "../support/visitor";

const rows = (page: Page) => page.getByRole("row").filter({ has: page.getByRole("rowheader") });
const status = (page: Page) => page.getByRole("main").getByRole("status");

test("a Manager restocks from the list, then opens the Variant to see and correct its stock", async ({
  page,
  addStaff,
  addProducts,
}) => {
  test.slow();
  const word = await addProducts(2);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Inventory" })
    .click();
  await page.getByLabel("Search by name or SKU").fill(word);
  await page.getByRole("button", { name: "Show" }).click();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).getByText("Low Stock")).toHaveCount(2);

  await page.getByRole("button", { name: `Record a change to ${word} 01` }).click();
  const dialog = page.getByRole("dialog", { name: `Stock of ${word} 01` });
  await dialog.getByLabel("What happened").selectOption("Damage");
  await dialog.getByLabel("How many were damaged").fill("1200");
  await dialog.getByRole("button", { name: "Record" }).click();
  await expect(
    dialog.getByText(`${word} 01 has a stock of 0, and it cannot fall below zero.`),
  ).toBeFocused();
  // What was typed is still there to correct.
  await dialog.getByLabel("What happened").selectOption("Restock");
  await expect(dialog.getByLabel("How many came in")).toHaveValue("1200");
  await dialog.getByRole("button", { name: "Record" }).click();
  await expect(page.getByText(`Recorded the restock of ${word} 01.`)).toBeFocused();
  await expect(rows(page).first().getByRole("cell")).toContainText([`${word}-01`, "1,200", ""]);
  await expect(rows(page).first().getByText("Low Stock")).toHaveCount(0);

  await page.getByRole("combobox", { name: "Stock", exact: true }).selectOption("Low Stock");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(status(page)).toHaveText("1 Variant, sorted by Name, ascending");
  await page.goto(`/inventory?search=${word}`);
  await page.getByRole("link", { name: `${word} 01` }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${word} 01`);
  await expect(page).toHaveTitle(`Stock of ${word} 01`);
  await page.getByLabel("What happened").selectOption("Stocktake");
  await page.getByLabel("Counted total").fill("1190");
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.getByText(`The stock of ${word} 01 is now as counted.`)).toBeFocused();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first().getByRole("cell")).toHaveText([
    "ReasonCorrection",
    "CauseRecorded by Cleo Hart",
    "Quantity-10",
    "Stock after1,190",
  ]);
  // Compared with the stock that there is now, without reloading the page.
  await page.getByLabel("Counted total").fill("1191");
  await page.getByRole("button", { name: "Record" }).click();
  await expect(rows(page)).toHaveCount(3);

  await page.getByLabel("Low-stock threshold of its own").fill("2000");
  await page.getByRole("button", { name: "Save threshold" }).click();
  await expect(page.getByText("Saved the threshold.")).toBeFocused();
  await expect(page.getByText("At or below 2,000.")).toBeVisible();

  await page.getByRole("combobox", { name: "Reason" }).selectOption("Restock");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(status(page)).toHaveText("1 Stock Movement, sorted by Time, descending");
});

test("a Product shows its stock, and with Options that of each Variant, but not to Support", async ({
  page,
  addStaff,
  addProducts,
  addProductWithOptions,
}) => {
  const word = await addProducts(1);
  const withOptions = await addProductWithOptions();
  await arriveAs(page, await addStaff({ role: "manager" }));

  await page.goto(`/products?search=${word}`);
  await page.getByRole("link", { name: `${word} 01` }).click();
  await page.getByRole("link", { name: `Low Stock 0 of ${word} 01` }).click();
  await expect(page).toHaveTitle(`Stock of ${word} 01`);
  await page.getByRole("link", { name: `Open ${word} 01` }).click();
  await expect(page).toHaveTitle(`${word} 01`);

  await page.goto(withOptions);
  await expect(page.getByRole("link", { name: "Low Stock 0 of M, Red" })).toBeVisible();

  await page.context().clearCookies();
  await arriveAs(page, await addStaff({ role: "support" }));
  await page.goto(withOptions);
  await expect(page.getByRole("table", { name: "Variants" })).toBeVisible();
  await expect(page.getByText("Stock")).toHaveCount(0);
  await page.goto("/inventory");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not part of your Role");
});
