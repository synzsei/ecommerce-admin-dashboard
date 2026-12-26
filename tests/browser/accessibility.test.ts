import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { contrast } from "../support/colors";
import { png } from "../support/images";
import { themePresets } from "@/operations/appearance";
import { arriveAs, arriveAsOwner, pagePaths, signIn, test } from "../support/visitor";

/** Checks what is on screen against WCAG 2.2 AA, contrast included. */
async function expectAccessible(page: Page, { except = [] as string[] } = {}) {
  const { violations, passes } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .disableRules(except)
    .analyze();
  const problems = violations.map(({ id, nodes }) => ({
    id,
    where: nodes.map((node) => `${node.target.join(" ")}: ${node.failureSummary}`),
  }));
  expect(problems, page.url()).toEqual([]);
  expect(passes.map(({ id }) => id)).toContain("color-contrast");
}

/** The contrast between the focused element's outline and whatever it is drawn over. */
async function focusContrast(page: Page) {
  const { name, outline, behind } = await page.evaluate(() => {
    const focused = document.activeElement!;
    let surface = focused.parentElement!;
    while (getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)") {
      surface = surface.parentElement!;
    }
    const { outlineStyle, outlineColor } = getComputedStyle(focused);
    return {
      name: focused.getAttribute("aria-label") ?? focused.textContent,
      outline: outlineStyle === "solid" ? outlineColor : undefined,
      behind: getComputedStyle(surface).backgroundColor,
    };
  });
  return { name, contrast: outline ? contrast(outline, behind) : 0 };
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test("signing in is accessible, also after a mistake", async ({ page }) => {
      await page.goto("/sign-in");
      await expectAccessible(page);

      await page.getByLabel("Email").fill("nobody@fernway.test");
      await page.getByLabel("Password").fill("wrong password");
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
      await expectAccessible(page);
    });

    test("signing in with a code is accessible, also after a mistake", async ({
      page,
      addStaff,
      turnOnTwoFactor,
    }) => {
      const person = await addStaff();
      await turnOnTwoFactor(person);
      await signIn(page, person);
      await expect(page.getByLabel("Code from your authenticator app")).toBeVisible();
      await expectAccessible(page);

      await page.getByLabel("Code from your authenticator app").fill("not a code");
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByText("That code is not right.")).toBeVisible();
      await expectAccessible(page);
    });

    test("setting up two-factor and changing it is accessible", async ({
      page,
      addStaff,
      turnOnTwoFactor,
    }) => {
      const person = await addStaff();
      await arriveAs(page, person);
      await page.goto("/profile");
      await page.getByRole("button", { name: "Set up" }).click();
      await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
      await expectAccessible(page);

      await turnOnTwoFactor(person);
      await page.reload();
      await page.getByRole("button", { name: "Make new backup codes" }).click();
      await page.getByLabel("Your password").fill(person.password);
      await expectAccessible(page);
      await page.getByRole("button", { name: "Make new backup codes" }).click();
      await expect(page.getByRole("button", { name: "I have saved them" })).toBeVisible();
      await expectAccessible(page);
    });

    test("an Invitation is accessible, whether or not it still works", async ({ page, invite }) => {
      await page.goto((await invite("support")).path);
      await expectAccessible(page);

      await page.goto("/invitation/made-up");
      await expectAccessible(page);
    });

    test("resetting a password is accessible, whether or not the link works", async ({
      page,
      addStaff,
      askForReset,
    }) => {
      await page.goto("/forgot-password");
      await expectAccessible(page);

      await page.goto(await askForReset(await addStaff()));
      await expectAccessible(page);

      await page.goto("/reset-password/made-up");
      await expectAccessible(page);
    });

    test("being refused a page is accessible", async ({ page, addStaff }) => {
      await arriveAs(page, await addStaff({ role: "support" }));

      await page.goto("/staff");
      await expectAccessible(page);
    });

    test("a Product's page is accessible, also when deleting it", async ({
      page,
      addStaff,
      addProducts,
    }) => {
      const word = await addProducts(1);
      await arriveAs(page, await addStaff());
      await page.goto(`/products?search=${word}`);
      await expectAccessible(page);
      await page.getByRole("link", { name: `${word} 01` }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${word} 01`);
      await expectAccessible(page);

      await page.getByRole("button", { name: "Delete" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page);
    });

    test("a Customer's page is accessible, whether or not it can be changed", async ({
      page,
      addStaff,
      addCustomer,
    }) => {
      const { id, name, email } = await addCustomer();
      await arriveAs(page, await addStaff());
      await page.goto(`/customers?search=${email}`);
      await expect(page.getByRole("link", { name })).toBeVisible();
      await expectAccessible(page);
      await page.goto(`/customers/${id}`);
      await expectAccessible(page);

      await page.context().clearCookies();
      await arriveAs(page, await addStaff({ role: "support" }));
      await page.goto(`/customers/${id}`);
      await expectAccessible(page);
    });

    test("a Product with images and Options is accessible, also when editing them", async ({
      page,
      addStaff,
      addProductWithOptions,
    }) => {
      const path = await addProductWithOptions();
      await arriveAs(page, await addStaff());
      await page.goto(path);
      await expect(page.getByRole("table", { name: "Variants" })).toBeVisible();
      const image = { mimeType: "image/png", buffer: Buffer.from(png) };
      await page.getByLabel("Choose images").setInputFiles([
        { name: "front.png", ...image },
        { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Not an image") },
        { name: "back.png", ...image },
      ]);
      await expect(page.getByText("Added 2 of 3 images.")).toBeVisible();
      await expectAccessible(page);

      await page.getByRole("button", { name: "Describe Image 2" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Edit M, Red" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page);
    });

    test("the stock of a Variant is accessible, also when recording a change", async ({
      page,
      addStaff,
      addProducts,
    }) => {
      const word = await addProducts(1);
      await arriveAs(page, await addStaff({ role: "manager" }));
      await page.goto(`/inventory?search=${word}`);
      await page.getByRole("button", { name: `Record a change to ${word} 01` }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("How many came in").fill("3");
      await expectAccessible(page);

      await dialog.getByRole("button", { name: "Record" }).click();
      await expect(page.getByText(`Recorded the restock of ${word} 01.`)).toBeFocused();
      await expectAccessible(page);
      await page.getByRole("link", { name: `${word} 01` }).click();
      await expect(page.getByRole("table", { name: "Stock Movements" })).toBeVisible();
      await expectAccessible(page);
    });

    test("putting an Order together is accessible, and so is the Order", async ({
      page,
      addStaff,
      addProducts,
      addCustomer,
      findVariants,
      stockUp,
    }) => {
      const word = await addProducts(1);
      const [{ id } = { id: "" }] = await findVariants(word);
      await stockUp(id, 2);
      const customer = await addCustomer();
      await arriveAs(page, await addStaff({ role: "manager" }));
      await page.goto(`/orders/new?variants=${word}`);
      await page.getByRole("button", { name: "Create a new Customer" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page);

      await page.goto(`/orders/new?customer=${customer.id}&variants=${word}`);
      await page.getByRole("button", { name: `Add ${word} 01` }).click();
      await page.getByLabel(`Quantity of ${word} 01`).fill("3");
      await page.getByRole("button", { name: "Place Order" }).click();
      await expect(page.getByText(`There are only 2 of ${word} 01 in stock.`)).toBeFocused();
      await expectAccessible(page);

      await page.getByLabel(`Quantity of ${word} 01`).fill("2");
      await page.getByRole("button", { name: "Place Order" }).click();
      await expect(page.getByRole("table", { name: "Order Lines" })).toBeVisible();
      await expectAccessible(page);
      await page.goto(`/orders?search=${customer.email}`);
      await expect(page.getByRole("table", { name: "Orders" })).toBeVisible();
      await expectAccessible(page);
    });

    test("an Order's page is accessible at every step, and so is shipping several", async ({
      page,
      addStaff,
      addProducts,
      findVariants,
      order,
    }) => {
      const word = await addProducts(1);
      const number = await order((await findVariants(word))[0]!.id);
      await arriveAs(page, await addStaff({ role: "manager" }));
      await page.goto(`/orders/${number}`);
      await page.getByRole("button", { name: "Correct the address" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Mark Shipped" }).click();
      await expect(page.getByText("The Order is now Shipped.")).toBeFocused();
      await page.getByRole("button", { name: "Record payment" }).click();
      await expect(page.getByText("The payment was recorded.")).toBeFocused();
      await expectAccessible(page);

      await page.goto(`/orders?search=%23${number}`);
      await page.getByRole("checkbox", { name: `Select Order #${number}` }).check();
      await page.getByRole("button", { name: "Mark selected Shipped" }).click();
      await expect(page.getByText(`Order #${number} is already Shipped.`)).toBeFocused();
      await expectAccessible(page);
    });

    for (const preset of themePresets) {
      test(`every page is accessible in ${preset}`, async ({ page, addStaff }) => {
        test.slow();
        await arriveAs(page, await addStaff({ appearance: { preset } }));

        for (const path of pagePaths) {
          await page.goto(path);
          await expectAccessible(page);
        }
      });

      test(`keyboard focus stands out on every surface in ${preset}`, async ({
        page,
        addStaff,
      }) => {
        await arriveAs(page, await addStaff({ appearance: { preset } }));
        // The current page fills its icon in the rail, so check that here and the rest below.
        await page.keyboard.press("Tab");
        await page.keyboard.press("Tab");
        const dashboard = await focusContrast(page);
        expect(dashboard.name).toBe("Dashboard");
        expect(dashboard.contrast).toBeGreaterThan(3);

        await page.goto("/building-blocks");
        const stops = await page
          // A group of radio buttons is one stop.
          .locator("a, button:enabled, select, textarea, input:not([type=radio]), input:checked")
          .filter({ visible: true })
          .count();
        // Its month, day, year and calendar are a stop each.
        const days = await page.locator("input[type=date]").filter({ visible: true }).count();
        for (let stop = 0; stop < stops + 3 * days; stop++) {
          await page.keyboard.press("Tab");
          const focus = await focusContrast(page);
          expect(focus.contrast, `focus on ${focus.name}`).toBeGreaterThan(3);
        }
      });

      test(`the open menus and dialog are accessible in ${preset}`, async ({ page, addStaff }) => {
        const person = await addStaff({ appearance: { preset } });
        await arriveAs(page, person);

        for (const name of ["Light or dark", person.name]) {
          await page.getByRole("button", { name }).click();
          await expect(page.getByRole("menu")).toBeVisible();
          // An open menu floats over the page, outside of its landmarks.
          await expectAccessible(page, { except: ["region"] });
          await page.keyboard.press("Escape");
        }

        await page.goto("/building-blocks");
        await page.getByRole("button", { name: "Dialog" }).click();
        await expect(page.getByRole("dialog", { name: "A question" })).toBeVisible();
        await expectAccessible(page);
      });
    }
  });
}

test("a segmented meter tells screen readers its value", async ({ page }) => {
  await arriveAsOwner(page);
  await page.goto("/building-blocks");

  const meter = page.getByRole("meter", { name: "Paid Orders shipped" });

  await expect(meter).toHaveAttribute("aria-valuenow", "18");
  await expect(meter).toHaveAttribute("aria-valuemax", "24");
  await expect(meter).toHaveAttribute("aria-valuetext", "18 of 24");
});
