import { expect, type Locator, type Page } from "@playwright/test";
import { cornerRadii, themePresets } from "@/operations/appearance";
import { contrast } from "../support/colors";
import { arriveAs, test } from "../support/visitor";

/** The values of a CSS property on everything found, in page order. */
async function styles(found: Locator, property: "backgroundColor" | "color" | "borderTopColor") {
  await expect(found.first()).toBeVisible();
  return found.evaluateAll(
    (elements, name) => elements.map((element) => getComputedStyle(element)[name]),
    property,
  );
}

const cardCalled = (page: Page, title: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

/** What a Theme Preset sets, and the status colors, as drawn on the building blocks page. */
async function readColors(page: Page) {
  return {
    accent: await styles(page.getByRole("button", { name: "Primary" }), "backgroundColor"),
    tint: await styles(cardCalled(page, "Meter on a tinted card"), "backgroundColor"),
    backdrop: await styles(page.locator("body"), "backgroundColor"),
    chart: await styles(cardCalled(page, "Chart colors").locator("[data-bar]"), "backgroundColor"),
    card: await styles(cardCalled(page, "Chart colors"), "backgroundColor"),
    edges: await styles(page.getByLabel("Empty input"), "borderTopColor"),
    meter: await styles(page.getByRole("meter").first().locator("span").first(), "backgroundColor"),
    status: [
      ...(await styles(cardCalled(page, "Status colors").locator("li"), "backgroundColor")),
      ...(await styles(cardCalled(page, "Status colors").locator("li, p > span"), "color")),
    ],
  };
}

for (const mode of ["light", "dark"] as const) {
  test(`every Theme Preset has its own colors in ${mode}, but the same status colors`, async ({
    browser,
    addStaff,
  }) => {
    test.slow();
    const looks = await Promise.all(
      themePresets.map(async (preset, index) => {
        const person = await addStaff({ appearance: { preset, mode } });
        const context = await browser.newContext({
          extraHTTPHeaders: { "x-forwarded-for": `10.1.${mode === "dark" ? 1 : 0}.${index}` },
        });
        const page = await context.newPage();
        await arriveAs(page, person);
        await page.goto("/building-blocks");
        const colors = await readColors(page);
        await context.close();
        return colors;
      }),
    );

    for (const part of ["accent", "tint", "backdrop", "chart"] as const) {
      const distinct = new Set(looks.map((look) => look[part].join()));
      expect(distinct.size, part).toBe(7);
    }
    expect(new Set(looks.map((look) => look.status.join())).size).toBe(1);
    // None of these are text, so the accessibility checks do not look at them.
    for (const { chart, edges, meter, card } of looks) {
      for (const shape of [...chart, ...edges, ...meter]) {
        expect(contrast(shape, card[0]!), shape).toBeGreaterThan(3);
      }
    }
  });
}

/** The size of the first corner in pixels, never more than fits. */
function corner(found: Locator) {
  return found.first().evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    const set = parseFloat(getComputedStyle(element).borderTopLeftRadius);
    return Math.min(set, width / 2, height / 2);
  });
}

async function readCorners(page: Page) {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  return {
    card: await corner(page.locator("section")),
    button: await corner(page.getByRole("button", { name: "Primary", exact: true })),
    input: await corner(page.getByLabel("Empty input")),
    rail: await corner(page.getByRole("banner")),
    menu: await corner(menu),
    "menu item": await corner(menu.getByRole("menuitem")),
    segment: await corner(page.getByRole("meter").locator("span")),
  };
}

/** How far from round something is, in pixels. */
async function cornerShortOfRound(found: Locator) {
  await expect(found.first()).toBeVisible();
  const { width, height } = (await found.first().boundingBox())!;
  expect(width).toBe(height);
  return width / 2 - (await corner(found));
}

test("the Corner Radius scales everything together, and leaves avatars and dots round", async ({
  browser,
  addStaff,
}) => {
  test.slow();
  const steps = await Promise.all(
    cornerRadii.map(async (radius, index) => {
      const person = await addStaff({ appearance: { radius } });
      const context = await browser.newContext({
        extraHTTPHeaders: { "x-forwarded-for": `10.2.0.${index}` },
      });
      const page = await context.newPage();
      await arriveAs(page, person);
      await page.goto("/building-blocks");
      expect(await cornerShortOfRound(page.locator("[data-initials]"))).toBe(0);
      expect(await cornerShortOfRound(page.locator("[data-dot]"))).toBe(0);
      const corners = await readCorners(page);
      await context.close();
      return corners;
    }),
  );

  const [square, ...softer] = steps;
  expect(square).toEqual({
    card: 0,
    button: 0,
    input: 0,
    rail: 0,
    menu: 0,
    "menu item": 0,
    segment: 0,
  });
  let previous = square!;
  for (const step of softer) {
    for (const part of ["card", "rail", "menu", "segment"] as const) {
      expect(step[part], part).toBeGreaterThan(previous[part]);
    }
    // These end up as capsules, and cannot get rounder than that.
    for (const part of ["button", "input"] as const) {
      expect(step[part], part).toBeGreaterThanOrEqual(previous[part]);
      expect(step[part], part).toBeGreaterThan(0);
    }
    // Follows the menu's corner from inside it, down to sharp.
    expect(step["menu item"]).toBeGreaterThanOrEqual(previous["menu item"]);
    expect(step["menu item"]).toBeLessThan(step.menu);
    previous = step;
  }
  expect(previous["menu item"]).toBeGreaterThan(0);
});
