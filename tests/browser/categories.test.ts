import { expect, type Page } from "@playwright/test";
import { sql } from "drizzle-orm";
import { arriveAs, test } from "../support/visitor";

const rows = (page: Page) => page.getByRole("row").filter({ has: page.getByRole("rowheader") });
const names = (page: Page) => page.getByRole("rowheader");
const status = (page: Page) => page.getByRole("main").getByRole("status");
const header = (page: Page, name: string) => page.getByRole("columnheader", { name });

async function search(page: Page, text: string) {
  await page.getByLabel("Search by name").fill(text);
  await page.getByRole("button", { name: "Show" }).click();
}

test("a Manager creates, renames and deletes a Category", async ({
  page,
  addStaff,
  addCategories,
}) => {
  const word = await addCategories(1);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Categories" })
    .click();
  const create = async (name: string) => {
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Create Category" }).click();
  };

  await create(`${word} 01`.toUpperCase());
  await expect(page.getByText("There is already a Category with this name.")).toBeFocused();
  await create(`${word} rugs`);
  await expect(page.getByText(`${word} rugs was created.`)).toBeFocused();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");

  await search(page, word);
  await expect(names(page)).toHaveText([`${word} 01`, `${word} rugs`]);
  const renameButton = page.getByRole("button", { name: `Rename ${word} rugs` });
  await renameButton.click();
  const dialog = page.getByRole("dialog", { name: `Rename ${word} rugs` });
  await expect(dialog.getByLabel("New name")).toBeFocused();
  await dialog.getByLabel("New name").fill(`${word} 01`);
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("There is already a Category with this name.")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(renameButton).toBeFocused();
  await page.keyboard.press("Enter");
  await dialog.getByLabel("New name").fill(`${word} 00`);
  await page.keyboard.press("Enter");
  await expect(page.getByText(`${word} rugs is now called ${word} 00.`)).toBeFocused();
  await expect(dialog).toHaveCount(0);
  await expect(names(page)).toHaveText([`${word} 00`, `${word} 01`]);

  await page.getByRole("button", { name: `Delete ${word} 00` }).click();
  await expect(page.getByText(`${word} 00 was deleted.`)).toBeFocused();
  await expect(names(page)).toHaveText([`${word} 01`]);
});

test("Support sees the Categories without a way to change them", async ({
  page,
  addStaff,
  addCategories,
}) => {
  const word = await addCategories(1);
  await arriveAs(page, await addStaff({ role: "support" }));

  await page.goto(`/categories?search=${word}`);

  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole("button")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Show" })).toBeVisible();
  await expect(header(page, "Actions")).toHaveCount(0);
});

test("a copied link opens the same view, and going back the previous one", async ({
  page,
  openOnAnotherDevice,
  addStaff,
  addCategories,
}) => {
  test.slow();
  const word = await addCategories(27);
  await arriveAs(page, await addStaff());
  await page.goto("/categories");

  await page.getByRole("combobox", { name: "Products" }).selectOption("Without Products");
  await search(page, word);
  await expect(status(page)).toHaveText("1 to 25 of 27 Categories, sorted by Name, ascending");
  await header(page, "Name").getByRole("link").click();
  await expect(status(page)).toHaveText("1 to 25 of 27 Categories, sorted by Name, descending");
  await expect(names(page).first()).toHaveText(`${word} 27`);
  await page.getByRole("link", { name: "Next" }).click();
  const lastPage = "26 to 27 of 27 Categories, sorted by Name, descending";
  await expect(status(page)).toHaveText(lastPage);

  const colleague = await openOnAnotherDevice();
  await arriveAs(colleague, await addStaff({ role: "support" }));
  await colleague.goto(page.url());
  await expect(status(colleague)).toHaveText(lastPage);
  await expect(names(colleague)).toHaveText([`${word} 02`, `${word} 01`]);
  await expect(colleague.getByLabel("Search by name")).toHaveValue(word);
  await expect(colleague.getByRole("combobox", { name: "Products" })).toHaveValue("nothing");
  await expect(header(colleague, "Name")).toHaveAttribute("aria-sort", "descending");

  await page.goBack();
  await expect(names(page).first()).toHaveText(`${word} 27`);
  await page.goBack();
  await expect(names(page).first()).toHaveText(`${word} 01`);
  await page.goBack();
  await expect(page).toHaveURL("/categories");
  await expect(page.getByLabel("Search by name")).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "Products" })).toHaveValue("");
});

test("the table works by keyboard, and says how it is sorted", async ({
  page,
  addStaff,
  addCategories,
}) => {
  const word = await addCategories(26);
  await arriveAs(page, await addStaff({ role: "support" }));
  await page.goto("/categories");

  await page.getByLabel("Search by name").fill(word);
  await page.keyboard.press("Enter");
  await expect(status(page)).toContainText("1 to 25 of 26");
  await expect(page.getByLabel("Search by name")).toBeFocused();
  await expect(header(page, "Name")).toHaveAttribute("aria-sort", "ascending");
  await expect(header(page, "Products")).toHaveAttribute("aria-sort", "none");

  // Past the filter and its button, and the link that shows everything.
  for (let stop = 0; stop < 5; stop++) await page.keyboard.press("Tab");
  const byProducts = header(page, "Products").getByRole("link");
  await expect(byProducts).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(status(page)).toContainText("sorted by Products, ascending");
  await expect(header(page, "Products")).toHaveAttribute("aria-sort", "ascending");
  await expect(header(page, "Name")).toHaveAttribute("aria-sort", "none");
  await expect(byProducts).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(status(page)).toContainText("sorted by Products, descending");

  // The link is gone from the last page, so the focus moves to what the table says it shows.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Next" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(status(page)).toContainText("26 to 26 of 26");
  await expect(status(page)).toBeFocused();
});

test("sorting alone does not count as narrowing the list", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff());

  await page.goto("/categories?sort=products&direction=desc");

  await expect(status(page)).toContainText("sorted by Products, descending");
  await expect(page.getByRole("link", { name: "Show everything" })).toHaveCount(0);
});

test("what is being typed survives sorting, and a search that is still loading", async ({
  page,
  db,
  addStaff,
  addCategories,
}) => {
  const word = await addCategories(2);
  await arriveAs(page, await addStaff());
  await page.goto("/categories");
  const field = page.getByLabel("Search by name");

  await field.fill(word);
  await header(page, "Name").getByRole("link").click();
  await expect(status(page)).toContainText("sorted by Name, descending");
  await expect(field).toHaveValue(word);

  await db.transaction(async (tx) => {
    await tx.execute(sql`lock table category in access exclusive mode`);
    await page.getByRole("button", { name: "Show" }).click();
    await expect(status(page)).toHaveText("Loading…");
    await field.fill(`${word} 02`);
  });
  await expect(names(page)).toHaveText([`${word} 02`, `${word} 01`]);
  await expect(field).toHaveValue(`${word} 02`);
});

test("renaming a Category that is gone says so", async ({ page, db, addStaff, addCategories }) => {
  const word = await addCategories(1);
  await arriveAs(page, await addStaff());
  await page.goto(`/categories?search=${word}`);
  await page.getByRole("button", { name: `Rename ${word} 01` }).click();
  await db.execute(sql`delete from category where name = ${`${word} 01`}`);

  await page.getByLabel("New name").fill(`${word} 02`);
  await page.keyboard.press("Enter");

  await expect(page.getByText("This Category no longer exists.")).toBeFocused();
});

test("the table says when it is loading and when nothing matches", async ({
  page,
  db,
  addStaff,
  addCategories,
}) => {
  const word = await addCategories(1);
  await arriveAs(page, await addStaff());

  // Nobody can read the Categories until this is over.
  await db.transaction(async (tx) => {
    await tx.execute(sql`lock table category in access exclusive mode`);
    await page.goto(`/categories?search=${word}`, { waitUntil: "commit" });
    await expect(status(page)).toHaveText("Loading…");
    await expect(rows(page)).toHaveCount(0);
  });
  await expect(status(page)).toHaveText("1 Category, sorted by Name, ascending");

  await db.transaction(async (tx) => {
    await tx.execute(sql`lock table category in access exclusive mode`);
    await search(page, `${word} sofa`);
    await expect(status(page)).toHaveText("Loading…");
    await expect(rows(page)).toHaveCount(1);
  });
  await expect(status(page)).toHaveText("No Categories match.");

  await page.getByRole("link", { name: "Show everything" }).click();
  await expect(page).toHaveURL("/categories");
  await expect(status(page)).toBeFocused();
  await expect(page.getByLabel("Search by name")).toHaveValue("");
});

test("a table without any rows says how the first one gets there", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff());
  await page.goto("/building-blocks");

  await expect(page.getByText("No samples yet.")).toBeVisible();
  await expect(page.getByText("How the first one gets here.")).toBeVisible();
});

test("a link that makes no sense still opens the list", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff());

  await page.goto(
    "/categories?search=%00&page=-1&sort=color&direction=up&holds=&constructor=x&holds=x",
  );
  await expect(status(page)).toContainText("sorted by Name, ascending");

  await page.goto("/categories?page=99999999999&search=made-up");
  await expect(status(page)).toHaveText("No Categories match.");
});

test("on a phone each row is a card, which can still be sorted", async ({
  page,
  addStaff,
  addCategories,
}) => {
  const word = await addCategories(2);
  await page.setViewportSize({ width: 360, height: 740 });
  await arriveAs(page, await addStaff());
  await page.goto(`/categories?search=${word}`);

  const [first, second] = await rows(page).all();
  const top = (await first!.boundingBox())!;
  const below = (await second!.boundingBox())!;
  expect(below.y).toBeGreaterThan(top.y + top.height);
  // The value and the actions sit below the name, each value next to what it is.
  const name = (await first!.getByRole("rowheader").boundingBox())!;
  const products = first!.getByRole("cell").first();
  await expect(products).toHaveText("Products0");
  expect((await products.boundingBox())!.y).toBeGreaterThanOrEqual(name.y + name.height);

  await header(page, "Name").getByRole("link").click();
  await expect(names(page)).toHaveText([`${word} 02`, `${word} 01`]);
});
