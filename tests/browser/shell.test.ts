import { expect, type Page } from "@playwright/test";
import { luminance } from "../support/colors";
import { arriveAs, arriveAsOwner, pagePaths, test } from "../support/visitor";

test("tabs lead to who is signed in, and the rail back to the dashboard", async ({ page }) => {
  await arriveAsOwner(page);
  const tabs = page.getByRole("navigation", { name: "Dashboard views" });
  await expect(tabs.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await tabs.getByRole("link", { name: "Your profile" }).click();

  await expect(page).toHaveURL("/profile");
  await expect(page.getByRole("heading", { name: "Signed in as Ada Park" })).toBeVisible();
  await expect(page.getByText("ada@fernway.test")).toBeVisible();
  await expect(page.getByText("Owner", { exact: true })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Your profile" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Dashboard" })
    .click();
  await expect(page).toHaveURL("/");
});

/** The mode a page is drawn in, judged by whether its text is lighter than its backdrop. */
async function modeOf(page: Page) {
  const { text, backdrop } = await page.evaluate(() => {
    const { color, backgroundColor } = getComputedStyle(document.body);
    return { text: color, backdrop: backgroundColor };
  });
  return luminance(text) > luminance(backdrop) ? "dark" : "light";
}

async function chooseMode(page: Page, choice: string) {
  await page.getByRole("button", { name: "Light or dark" }).click();
  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("menuitemradio", { name: choice }).click();
  await saved;
}

test("the mode follows the device until one is chosen, and the choice is kept", async ({
  page,
  addStaff,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await arriveAs(page, await addStaff());
  expect(await modeOf(page)).toBe("dark");
  await page.emulateMedia({ colorScheme: "light" });
  expect(await modeOf(page)).toBe("light");

  await chooseMode(page, "Dark");
  await expect.poll(() => modeOf(page)).toBe("dark");
  await page.reload();
  expect(await modeOf(page)).toBe("dark");
  await page.goto("/profile");
  expect(await modeOf(page)).toBe("dark");

  await page.emulateMedia({ colorScheme: "dark" });
  await chooseMode(page, "Light");
  await expect.poll(() => modeOf(page)).toBe("light");
  await page.reload();
  expect(await modeOf(page)).toBe("light");

  await chooseMode(page, "Same as device");
  await expect.poll(() => modeOf(page)).toBe("dark");
  await page.reload();
  expect(await modeOf(page)).toBe("dark");
});

test("an unknown address keeps the chosen mode", async ({ page, addStaff }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await arriveAs(page, await addStaff());
  await chooseMode(page, "Dark");

  await page.goto("/no-such-page");

  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  expect(await modeOf(page)).toBe("dark");
});

test("the rail and its menus work by keyboard", async ({ page, addStaff }) => {
  const person = await addStaff();
  await arriveAs(page, person);
  const main = page.getByRole("navigation", { name: "Main" });
  const tabs = page.getByRole("navigation", { name: "Dashboard views" });
  const modeButton = page.getByRole("button", { name: "Light or dark" });

  for (const stop of [
    page.getByRole("link", { name: "Skip to content" }),
    main.getByRole("link", { name: "Dashboard" }),
    main.getByRole("link", { name: "Orders" }),
    main.getByRole("link", { name: "Products" }),
    main.getByRole("link", { name: "Inventory" }),
    main.getByRole("link", { name: "Categories" }),
    main.getByRole("link", { name: "Customers" }),
    main.getByRole("link", { name: "Staff" }),
    main.getByRole("link", { name: "Activity Log" }),
    main.getByRole("link", { name: "Store Settings" }),
    modeButton,
    page.getByRole("button", { name: person.name }),
    tabs.getByRole("link", { name: "Overview" }),
    tabs.getByRole("link", { name: "Your profile" }),
  ]) {
    await page.keyboard.press("Tab");
    await expect(stop).toBeFocused();
    await expect(stop).toBeInViewport();
    await expect(stop).toHaveCSS("outline-style", "solid");
  }

  await modeButton.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio", { name: "Light" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const dark = page.getByRole("menuitemradio", { name: "Dark" });
  await expect(dark).toBeFocused();
  await expect(dark).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(modeButton).toBeFocused();
  expect(await modeOf(page)).toBe("dark");

  await page.keyboard.press("Enter");
  await expect(dark).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(modeButton).toBeFocused();
});

test("the keyboard can skip the rail", async ({ page }) => {
  await arriveAsOwner(page);

  await page.keyboard.press("Tab");
  const skip = (await page.getByRole("link", { name: "Skip to content" }).boundingBox())!;
  const rail = (await page.getByRole("banner").boundingBox())!;
  expect(skip.height).toBeGreaterThanOrEqual(44);
  expect(skip.x).toBeGreaterThan(rail.x + rail.width);

  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");

  await expect(page.getByRole("link", { name: "Overview" })).toBeFocused();
});

test.describe("on a phone 360 px wide", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  const sidewaysScroll = (page: Page) =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );

  test("nothing scrolls sideways", async ({
    page,
    addStaff,
    addProducts,
    addProductWithOptions,
    addCustomer,
    findVariants,
    stockUp,
    order,
    askForReset,
    invite,
  }) => {
    test.slow();
    for (const path of [
      "/sign-in",
      (await invite("support")).path,
      "/invitation/made-up",
      "/forgot-password",
      await askForReset(await addStaff()),
      "/reset-password/made-up",
    ]) {
      await page.goto(path);
      expect(await sidewaysScroll(page), path).toBe(0);
    }

    await arriveAsOwner(page);
    for (const path of pagePaths) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await sidewaysScroll(page), path).toBe(0);
    }
    const word = await addProducts(1);
    await page.goto(`/products?search=${word}`);
    expect(await sidewaysScroll(page), "a list of Products").toBe(0);
    await page.getByRole("link", { name: `${word} 01` }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${word} 01`);
    expect(await sidewaysScroll(page), "a Product").toBe(0);
    await page.goto(`/inventory?search=${word}`);
    expect(await sidewaysScroll(page), "the Inventory").toBe(0);
    await page.getByRole("link", { name: `${word} 01` }).click();
    await expect(page.getByRole("heading", { name: "Stock Movements" })).toBeVisible();
    expect(await sidewaysScroll(page), "the stock of a Variant").toBe(0);
    await page.goto(await addProductWithOptions());
    await expect(page.getByRole("table", { name: "Variants" })).toBeVisible();
    expect(await sidewaysScroll(page), "a Product with Options").toBe(0);
    const customer = await addCustomer();
    await page.goto(`/customers?search=${customer.email}`);
    await page.getByRole("link", { name: customer.name }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(customer.name);
    expect(await sidewaysScroll(page), "a Customer").toBe(0);
    const [{ id } = { id: "" }] = await findVariants(word);
    await page.goto(`/orders/${await order(id)}`);
    await expect(page.getByRole("table", { name: "Order Lines" })).toBeVisible();
    expect(await sidewaysScroll(page), "an Order").toBe(0);
    await stockUp(id, 1);
    await page.goto(`/orders/new?customer=${customer.id}&variants=${word}`);
    await page.getByRole("button", { name: `Add ${word} 01` }).click();
    await expect(page.getByLabel(`Quantity of ${word} 01`)).toBeVisible();
    expect(await sidewaysScroll(page), "a new Order").toBe(0);
  });

  test("the rail is a bottom bar and the grid a single column", async ({ page }) => {
    await arriveAsOwner(page);

    const bar = (await page.getByRole("banner").boundingBox())!;
    expect(bar.width).toBeGreaterThan(300);
    expect(bar.y).toBeGreaterThan(600);

    // Side by side within the bar, each large enough to touch.
    const icons = await page
      .getByRole("banner")
      .locator("a, button")
      .filter({ visible: true })
      .all();
    let end = bar.x;
    for (const icon of icons) {
      const box = (await icon.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(end);
      end = box.x + box.width;
    }
    expect(end).toBeLessThan(bar.x + bar.width);

    const cards = await page.getByRole("heading", { level: 2 }).all();
    const boxes = await Promise.all(cards.map(async (card) => (await card.boundingBox())!));
    expect(boxes.length).toBeGreaterThan(1);
    expect(new Set(boxes.map((box) => box.x)).size).toBe(1);

    await page.getByRole("button", { name: "Ada Park" }).click();
    await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
  });

  test("pages that do not fit into the bottom bar are in its menu", async ({ page, addStaff }) => {
    await arriveAs(page, await addStaff());
    const main = page.getByRole("navigation", { name: "Main" });
    await expect(main.getByRole("link")).toHaveCount(4);

    await main.getByRole("button", { name: "More pages" }).click();
    await page.getByRole("menuitem", { name: "Activity Log" }).click();

    await expect(page).toHaveURL("/activity");
    await main.getByRole("button", { name: "More pages" }).click();
    await expect(page.getByRole("menuitem", { name: "Activity Log" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.keyboard.press("Escape");

    // Everything that Support may open fits.
    await page.context().clearCookies();
    await arriveAs(page, await addStaff({ role: "support" }));
    await expect(main.getByRole("link")).toHaveCount(5);
    await expect(main.getByRole("button")).toHaveCount(0);
  });
});
