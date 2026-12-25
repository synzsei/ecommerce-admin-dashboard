import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { product, variant } from "@/server/db/schema";
import { arriveAs, test } from "../support/visitor";

const names = (page: Page) => page.getByRole("rowheader");
const status = (page: Page) => page.getByRole("main").getByRole("status");

async function search(page: Page, text: string) {
  await page.getByLabel("Search by name or SKU").fill(text);
  await page.getByRole("button", { name: "Show" }).click();
}

test("a Manager creates a Product, puts it on sale, changes it and deletes it", async ({
  page,
  addStaff,
  addCategories,
}) => {
  test.slow();
  const word = await addCategories(1);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Products" })
    .click();
  await page.getByRole("link", { name: "Create a Product" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A new Product");

  await page.getByLabel("Name").fill(`${word} table`);
  await page.getByLabel("Description").fill("Solid oak.\nMade in Portugal.");
  await page.getByLabel("Category").selectOption(`${word} 01`);
  await page.getByLabel("SKU").fill(`${word}-T`);
  await page.getByLabel("Price (USD)", { exact: true }).fill("129.5");
  await page.getByLabel('"Compare at" price (USD)').fill("100");
  await page.getByRole("button", { name: "Create as a Draft" }).click();
  await expect(
    page.getByText('The "compare at" price must be higher than the price.'),
  ).toBeFocused();
  // What was typed is still there to correct.
  await expect(page.getByLabel("Name")).toHaveValue(`${word} table`);
  await expect(page.getByLabel("Category").locator("option:checked")).toHaveText(`${word} 01`);
  await page.getByLabel('"Compare at" price (USD)').fill("149");
  await page.getByRole("button", { name: "Create as a Draft" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${word} table`);
  await expect(page).toHaveTitle(`${word} table`);
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Price (USD)", { exact: true })).toHaveValue("129.50");
  await page.getByRole("button", { name: "Make Active" }).click();
  await expect(page.getByText(`${word} table is now Active.`)).toBeFocused();
  await page.getByLabel("Price (USD)", { exact: true }).fill("139");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Saved the details.")).toBeFocused();
  await expect(page.getByLabel("Price (USD)", { exact: true })).toHaveValue("139.00");

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Products" })
    .click();
  await search(page, `${word}-t`);
  const row = page.getByRole("row").filter({ has: names(page) });
  await expect(row).toHaveCount(1);
  await expect(row.getByRole("cell")).toHaveText([
    `SKU${word}-T`,
    `Category${word} 01`,
    "Price$139.00",
    "Product StatusActive",
  ]);

  await row.getByRole("link", { name: `${word} table` }).click();
  const deleteButton = page.getByRole("button", { name: "Delete" });
  await deleteButton.click();
  const dialog = page.getByRole("dialog", { name: `Delete ${word} table?` });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(deleteButton).toBeFocused();
  await deleteButton.click();
  await dialog.getByRole("button", { name: "Delete for good" }).click();
  await expect(page).toHaveURL("/products");
  await search(page, word);
  await expect(status(page)).toHaveText("No Products match.");
  // Back past the list, and not to the page of what is gone.
  await page.goBack();
  await expect(page).toHaveURL("/products");
  await page.goBack();
  await expect(page).toHaveURL(/search=/);
});

test("several Products are archived at once from the list, and one made Active again", async ({
  page,
  addStaff,
  addProducts,
}) => {
  const word = await addProducts(3);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/products?search=${word}`);
  const archive = page.getByRole("button", { name: "Archive selected" });

  await archive.click();
  await expect(page.getByText("Select at least one Product.")).toBeFocused();
  await page.getByRole("checkbox", { name: `Select ${word} 01` }).check();
  const third = page.getByRole("checkbox", { name: `Select ${word} 03` });
  let changes = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") changes++;
  });
  await third.focus();
  await page.keyboard.press("Space");
  // Browsers take this as pressing the button of the form.
  await page.keyboard.press("Enter");
  await archive.click();
  await expect(page.getByText("2 Products are now Archived.")).toBeFocused();
  expect(changes).toBe(1);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);

  await page.getByLabel("Product Status").selectOption("Archived");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(names(page)).toHaveText([`${word} 01`, `${word} 03`]);
  await page.getByRole("link", { name: `${word} 01` }).click();
  await page.getByRole("button", { name: "Make Active" }).click();
  await expect(page.getByText(`${word} 01 is now Active.`)).toBeFocused();

  await page.goto(`/products?search=${word}`);
  await page.getByRole("button", { name: "Select all on this page" }).click();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(3);
  await page.getByRole("button", { name: "Select none" }).click();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
});

test("whoever deletes a Product that has been ordered is offered to archive it instead", async ({
  page,
  db,
  order,
  addStaff,
  addProducts,
}) => {
  const word = await addProducts(1);
  const [{ id } = { id: "" }] = await db
    .select()
    .from(product)
    .where(eq(product.name, `${word} 01`));
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/products/${id}`);
  const refusal = `${word} 01 has been ordered, so it cannot be deleted. Archive it instead.`;
  const dialog = page.getByRole("dialog");

  // It is ordered after the page has loaded.
  await page.getByRole("button", { name: "Delete" }).click();
  const [only] = await db.select().from(variant).where(eq(variant.productId, id));
  await order(only!.id);
  await dialog.getByRole("button", { name: "Delete for good" }).click();
  await expect(dialog.getByText(refusal)).toBeFocused();
  await expect(dialog.getByRole("button", { name: "Delete for good" })).toHaveCount(0);

  // And before.
  await page.reload();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(dialog.getByText(refusal)).toBeVisible();
  await dialog.getByRole("button", { name: "Archive instead" }).click();
  await expect(page.getByText(`${word} 01 is now Archived.`)).toBeFocused();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
});

test("Support sees the Products without a way to change them", async ({
  page,
  addStaff,
  addProducts,
}) => {
  const word = await addProducts(1);
  await arriveAs(page, await addStaff({ role: "support" }));

  await page.goto(`/products?search=${word}`);
  await expect(names(page)).toHaveText([`${word} 01`]);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create a Product" })).toHaveCount(0);

  await page.getByRole("link", { name: `${word} 01` }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${word} 01`);
  await expect(page.getByText(`${word}-01`, { exact: true })).toBeVisible();
  await expect(page.getByText("$10.00")).toBeVisible();
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("textbox")).toHaveCount(0);

  await page.goto("/products/new");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not part of your Role");
});

test('nothing about a simple Product says "Variant"', async ({ page, addStaff, addProducts }) => {
  const word = await addProducts(1);

  for (const role of ["owner", "support"] as const) {
    await page.context().clearCookies();
    await arriveAs(page, await addStaff({ role }));
    await page.goto(`/products?search=${word}`);
    await expect(names(page)).toHaveCount(1);
    await expect(page.locator("body")).not.toContainText(/variant/i);
    await page.getByRole("link", { name: `${word} 01` }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${word} 01`);
    await expect(page.locator("body")).not.toContainText(/variant/i);
    if (role === "support") continue;
    await page.goto("/products/new");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/variant/i);
    await page.goto("/activity");
    // Other tests, which run side by side, fill the log with what they do to Variants.
    const entries = page.getByRole("listitem").filter({ hasText: word });
    await expect(entries.filter({ hasText: "Created the Product" })).toBeVisible();
    await expect(entries.filter({ hasText: /variant/i })).toHaveCount(0);
  }
});

test("a Product that does not exist leads nowhere", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff());

  await page.goto("/products/made-up");

  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
});

test("a Manager adds Options, and sets the SKU and prices of the Variants they make", async ({
  page,
  addStaff,
  addProducts,
}) => {
  test.slow();
  const word = await addProducts(1);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/products?search=${word}`);
  await page.getByRole("link", { name: `${word} 01` }).click();

  await page.getByRole("button", { name: "Add an Option" }).click();
  await expect(page.getByLabel("Name, such as Size")).toBeFocused();
  await page.keyboard.type("Size");
  await page.getByLabel("Value 1 of Size").fill("S");
  // Enter goes on to the next value.
  await page.getByLabel("Value 1 of Size").press("Enter");
  await expect(page.getByLabel("Value 2 of Size")).toBeFocused();
  await page.keyboard.type("M");
  await page.getByRole("button", { name: "Add an Option" }).click();
  await page.keyboard.type("Color");
  await page.getByLabel("Value 1 of Color").fill("Red");
  await page.getByRole("button", { name: "Add a value to Color" }).click();
  await page.keyboard.type("Blue");
  await expect(page.getByText("Saving adds 3 Variants.")).toBeVisible();
  await page.getByRole("button", { name: "Save Options" }).click();
  await expect(page.getByText("Saved the Options.")).toBeFocused();
  await expect(names(page)).toHaveText(["S, Red", "S, Blue", "M, Red", "M, Blue"]);
  await expect(page.getByRole("row").nth(1)).toContainText(`${word}-01`);
  // Each Variant has its own now.
  await expect(page.getByLabel("SKU")).toHaveCount(0);

  await page.getByRole("button", { name: "Edit M, Blue" }).click();
  const dialog = page.getByRole("dialog", { name: "M, Blue" });
  await dialog.getByLabel("SKU").fill(`${word}-01`);
  await dialog.getByRole("button", { name: "Save Variant" }).click();
  await expect(dialog.getByText("Another Product or Variant already has this SKU.")).toBeFocused();
  await dialog.getByLabel("SKU").fill(`${word}-MB`);
  await dialog.getByRole("button", { name: "Save Variant" }).click();
  await expect(page.getByText("Saved M, Blue.")).toBeFocused();
  await expect(page.getByRole("cell", { name: `${word}-MB` })).toBeVisible();

  await page.getByRole("checkbox", { name: "Select M, Red" }).check();
  await page.getByRole("checkbox", { name: "Select M, Blue" }).check();
  await page.getByLabel("Amount (USD)").fill("12");
  await page.getByRole("button", { name: "Set for selected" }).click();
  await expect(page.getByText("Saved the price of 2 Variants.")).toBeFocused();
  await expect(page.getByRole("cell", { name: "$12.00" })).toHaveCount(2);

  await page.goto(`/products?search=${word}-mb`);
  const row = page.getByRole("row").filter({ has: names(page) });
  await expect(row).toContainText(`${word}-01 and 3 more`);
  await expect(row).toContainText("$10.00 – $12.00");
});

test("what was typed in the details stays there while the first Option is saved, or the last removed", async ({
  page,
  addStaff,
  addProducts,
}) => {
  const word = await addProducts(1);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/products?search=${word}`);
  await page.getByRole("link", { name: `${word} 01` }).click();
  const name = page.getByLabel("Name", { exact: true });
  const description = page.getByLabel("Description");

  await name.fill(`${word} shirt`);
  await description.fill("Washed linen.");
  await page.getByRole("button", { name: "Add an Option" }).click();
  await page.keyboard.type("Size");
  await page.getByLabel("Value 1 of Size").fill("S");
  await page.getByRole("button", { name: "Save Options" }).click();
  await expect(page.getByText("Saved the Options.")).toBeFocused();
  await expect(page.getByLabel("SKU")).toHaveCount(0);
  await expect(name).toHaveValue(`${word} shirt`);
  await expect(description).toHaveValue("Washed linen.");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Saved the details.")).toBeFocused();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${word} shirt`);

  await description.fill("Washed linen, made in Portugal.");
  await page.getByRole("button", { name: "Remove Option Size" }).click();
  await page.getByRole("button", { name: "Save Options" }).click();
  await expect(page.getByLabel("SKU")).toHaveValue(`${word}-01`);
  await expect(description).toHaveValue("Washed linen, made in Portugal.");
});

test("values are reordered by keyboard, and Variants removed, added again and taken off sale", async ({
  page,
  db,
  order,
  addStaff,
  addProducts,
}) => {
  test.slow();
  const word = await addProducts(1);
  const [{ id } = { id: "" }] = await db
    .select()
    .from(product)
    .where(eq(product.name, `${word} 01`));
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/products/${id}`);
  await page.getByRole("button", { name: "Add an Option" }).click();
  await page.keyboard.type("Size");
  await page.getByLabel("Value 1 of Size").fill("S");
  for (const size of ["M", "L"]) {
    await page.keyboard.press("Enter");
    await page.keyboard.type(size);
  }

  await page.getByRole("button", { name: "Move value L up" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Move value L up" })).toBeFocused();
  await expect(page.getByText("L is now 2 of 3.")).toBeAttached();
  await page.keyboard.press("Enter");
  // It cannot go further up.
  await expect(page.getByRole("button", { name: "Move value L down" })).toBeFocused();
  await page.getByRole("button", { name: "Save Options" }).click();
  await expect(names(page)).toHaveText(["L", "S", "M"]);

  const removeButton = page.getByRole("button", { name: "Remove M" });
  await removeButton.click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove Variant" }).click();
  await expect(page.getByText("M was removed.")).toBeFocused();
  await expect(names(page)).toHaveText(["L", "S"]);
  await page.getByRole("button", { name: "Add Variant" }).click();
  await expect(page.getByText("M was added.")).toBeFocused();
  await expect(names(page)).toHaveText(["L", "S", "M"]);

  // It is ordered after the page has loaded. As the first, it kept the SKU of the Product.
  const [ordered] = await db
    .select()
    .from(variant)
    .where(eq(variant.sku, `${word}-01`));
  expect(ordered).toBeDefined();
  await page.getByRole("button", { name: "Remove L" }).click();
  await order(ordered!.id);
  await page.getByRole("dialog").getByRole("button", { name: "Remove Variant" }).click();
  await expect(
    page.getByText(
      "L has been ordered, so it cannot be removed. You can take it off sale instead.",
    ),
  ).toBeFocused();
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Take off sale L" }).click();
  await expect(page.getByText("L is now off sale.")).toBeFocused();
  await expect(page.getByRole("button", { name: "Put on sale L" })).toBeVisible();
});
