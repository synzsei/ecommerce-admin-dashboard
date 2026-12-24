import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { arriveAsOwner, test } from "../support/visitor";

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
function focusContrast(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const paint = (color: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const luminance = (color: string) => {
      const [red, green, blue] = paint(color).map((channel) => {
        const share = channel / 255;
        return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };

    const focused = document.activeElement!;
    let behind = focused.parentElement!;
    while (paint(getComputedStyle(behind).backgroundColor)[3] !== 255) {
      behind = behind.parentElement!;
    }
    const { outlineStyle, outlineColor } = getComputedStyle(focused);
    const [lighter, darker] = [outlineColor, getComputedStyle(behind).backgroundColor]
      .map(luminance)
      .sort((a, b) => b - a);
    return {
      name: focused.getAttribute("aria-label") ?? focused.textContent,
      contrast: outlineStyle === "solid" ? (lighter! + 0.05) / (darker! + 0.05) : 0,
    };
  });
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

    test("every page is accessible", async ({ page }) => {
      await arriveAsOwner(page);

      for (const path of ["/", "/profile", "/building-blocks", "/no-such-page"]) {
        await page.goto(path);
        await expectAccessible(page);
      }
    });

    test("keyboard focus stands out on every surface", async ({ page }) => {
      await arriveAsOwner(page);
      // The current page fills its icon in the rail, so check that here and the rest below.
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      const dashboard = await focusContrast(page);
      expect(dashboard.name).toBe("Dashboard");
      expect(dashboard.contrast).toBeGreaterThan(3);

      await page.goto("/building-blocks");
      const stops = await page.locator("a, button:enabled, input").count();
      for (let stop = 0; stop < stops; stop++) {
        await page.keyboard.press("Tab");
        const { name, contrast } = await focusContrast(page);
        expect(contrast, `focus on ${name}`).toBeGreaterThan(3);
      }
    });

    test("the open menus are accessible", async ({ page }) => {
      await arriveAsOwner(page);

      for (const name of ["Light or dark", "Ada Park"]) {
        await page.getByRole("button", { name }).click();
        await expect(page.getByRole("menu")).toBeVisible();
        // An open menu floats over the page, outside of its landmarks.
        await expectAccessible(page, { except: ["region"] });
        await page.keyboard.press("Escape");
      }
    });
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

test("an unknown address keeps the chosen mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await arriveAsOwner(page);
  const backdrop = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.getByRole("button", { name: "Light or dark" }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  const chosen = await backdrop();

  await page.goto("/no-such-page");

  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  expect(await backdrop()).toBe(chosen);
});
