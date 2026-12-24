import { expect, type Page } from "@playwright/test";
import { arriveAsOwner, test } from "../support/visitor";

test("tabs lead from the dashboard to who is signed in, and back", async ({ page }) => {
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
function modeOf(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const { color, backgroundColor } = getComputedStyle(document.body);
    const [text, backdrop] = [color, backgroundColor].map((paint) => {
      canvas.fillStyle = paint;
      canvas.fillRect(0, 0, 1, 1);
      const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data;
      return red! + green! + blue!;
    });
    return text! > backdrop! ? "dark" : "light";
  });
}

async function chooseMode(page: Page, choice: string) {
  await page.getByRole("button", { name: "Light or dark" }).click();
  await page.getByRole("menuitemradio", { name: choice }).click();
}

test("the mode follows the device until one is chosen, and the choice is kept", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await arriveAsOwner(page);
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

test("the rail and its menus work by keyboard", async ({ page }) => {
  await arriveAsOwner(page);
  const main = page.getByRole("navigation", { name: "Main" });
  const tabs = page.getByRole("navigation", { name: "Dashboard views" });
  const modeButton = page.getByRole("button", { name: "Light or dark" });

  for (const stop of [
    page.getByRole("link", { name: "Skip to content" }),
    main.getByRole("link", { name: "Dashboard" }),
    modeButton,
    page.getByRole("button", { name: "Ada Park" }),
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

  test("nothing scrolls sideways", async ({ page }) => {
    await page.goto("/sign-in");
    expect(await sidewaysScroll(page)).toBe(0);

    await arriveAsOwner(page);
    for (const path of ["/", "/profile", "/building-blocks", "/no-such-page"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await sidewaysScroll(page), path).toBe(0);
    }
  });

  test("the rail is a bottom bar and the grid a single column", async ({ page }) => {
    await arriveAsOwner(page);

    const bar = (await page.getByRole("banner").boundingBox())!;
    expect(bar.width).toBeGreaterThan(300);
    expect(bar.y).toBeGreaterThan(600);

    const cards = await page.getByRole("heading", { level: 2 }).all();
    const boxes = await Promise.all(cards.map(async (card) => (await card.boundingBox())!));
    expect(boxes.length).toBeGreaterThan(1);
    expect(new Set(boxes.map((box) => box.x)).size).toBe(1);

    await page.getByRole("button", { name: "Ada Park" }).click();
    await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
  });
});
