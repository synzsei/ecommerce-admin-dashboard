import { expect, type Page, type Route } from "@playwright/test";
import { arriveAs, test } from "../support/visitor";

/** What a page is drawn with: its backdrop, and the corners of its first card. */
function look(page: Page) {
  return page.evaluate(() => ({
    backdrop: getComputedStyle(document.body).backgroundColor,
    corner: getComputedStyle(document.querySelector("section")!).borderTopLeftRadius,
  }));
}

const limeByDay = { backdrop: "rgb(221, 229, 205)", corner: "36px" };
const oceanByNight = { backdrop: "rgb(16, 28, 35)", corner: "0px" };

const choose = (page: Page, group: string, choice: string) =>
  page
    .getByRole("group", { name: group, exact: true })
    .getByRole("radio", { name: choice })
    .check();

async function chooseOceanByNight(page: Page) {
  await choose(page, "Theme Preset", "Ocean");
  await choose(page, "Corner Radius", "Square");
  await choose(page, "Light or dark", "Dark");
}

const save = (page: Page) => page.getByRole("button", { name: "Save my look" }).click();

/** Holds up everything saved from here on, and lets the test decide what comes of it. */
async function holdSaves(page: Page) {
  const held: Route[] = [];
  await page.route("**/*", (route) =>
    route.request().method() === "POST" ? void held.push(route) : route.fallback(),
  );
  return async function next() {
    await expect.poll(() => held.length).toBeGreaterThan(0);
    return held.shift()!;
  };
}

test("choices are previewed at once, and once saved they follow to another device", async ({
  page,
  openOnAnotherDevice,
  addStaff,
}) => {
  const person = await addStaff();
  await arriveAs(page, person);
  await page.getByRole("button", { name: person.name }).click();
  await page.getByRole("menuitem", { name: "Appearance" }).click();
  await expect(page).toHaveURL("/appearance");
  expect(await look(page)).toEqual(limeByDay);

  await chooseOceanByNight(page);
  expect(await look(page)).toEqual(oceanByNight);

  const other = await openOnAnotherDevice();
  await arriveAs(other, person);
  expect(await look(other)).toEqual(limeByDay);

  await save(page);
  await expect(page.getByText("Saved. This is your look on every device.")).toBeVisible();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page).toHaveURL("/");
  expect(await look(page)).toEqual(oceanByNight);

  await other.reload();
  expect(await look(other)).toEqual(oceanByNight);
  await other.goto("/appearance");
  await expect(other.getByRole("radio", { name: "Ocean" }).first()).toBeChecked();
});

test("leaving without saving brings the saved look back", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff());
  await page.goto("/appearance");

  await chooseOceanByNight(page);
  await expect(page.getByText("Not saved yet")).toBeVisible();
  await page.getByRole("link", { name: "Overview" }).click();

  await expect(page).toHaveURL("/");
  expect(await look(page)).toEqual(limeByDay);
});

test("a mode chosen in the rail replaces the one being previewed", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff({ appearance: { mode: "light" } }));
  await page.goto("/appearance");
  await choose(page, "Theme Preset", "Ocean");
  await choose(page, "Light or dark", "Same as device");

  await page.getByRole("button", { name: "Light or dark" }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();

  const modes = page.getByRole("group", { name: "Light or dark" });
  await expect(modes.getByRole("radio", { name: "Dark" })).toBeChecked();
  // The Theme Preset is still a preview.
  expect(await look(page)).toEqual({ backdrop: oceanByNight.backdrop, corner: "36px" });
  await expect(page.getByText("Not saved yet")).toBeVisible();
});

test("a choice that could not be saved says so, and can be saved again", async ({
  page,
  addStaff,
}) => {
  await arriveAs(page, await addStaff());
  await page.goto("/appearance");
  await chooseOceanByNight(page);

  await page.route("/appearance", (route) => route.abort());
  await save(page);
  await expect(page.getByText("Your look was not saved. Try again.")).toBeVisible();
  expect(await look(page)).toEqual(oceanByNight);

  await page.unroute("/appearance");
  await save(page);
  await expect(page.getByText("Saved. This is your look on every device.")).toBeVisible();
});

test("pages come from the server in the chosen look", async ({
  page,
  openOnAnotherDevice,
  addStaff,
}) => {
  const person = await addStaff({
    appearance: { preset: "ocean", radius: "square", mode: "dark" },
  });
  await arriveAs(page, person);

  // Without scripts, nothing can correct the look after the page has loaded.
  const plain = await openOnAnotherDevice({
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
  });
  for (const path of ["/", "/profile", "/appearance"]) {
    await plain.goto(path);
    expect(await look(plain), path).toEqual(oceanByNight);
  }
});

test("signing in and out never shows a page in another look", async ({ page, addStaff }) => {
  // A slow connection, so that anything drawn in two steps is seen in two steps.
  await page.route("**/*", async (route) => {
    if (route.request().headers()["rsc"]) await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue();
  });
  // Notes the backdrop behind each headline, in every frame that is drawn.
  const seen = new Set<string>();
  await page.exposeFunction("note", (sight: string) => seen.add(sight));
  await page.addInitScript(() => {
    const note = (window as unknown as { note(sight: string): void }).note;
    let last = "";
    (function watch() {
      const headline = document.querySelector("h1")?.textContent;
      if (headline) {
        const sight = `${headline}: ${getComputedStyle(document.body).backgroundColor}`;
        if (sight !== last) note((last = sight));
      }
      requestAnimationFrame(watch);
    })();
  });
  const person = await addStaff({ appearance: { preset: "ocean", mode: "dark" } });

  await arriveAs(page, person);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Managing");
  expect(await look(page)).toMatchObject({ backdrop: oceanByNight.backdrop });
  await page.getByRole("button", { name: person.name }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sign");
  await expect(page.locator("body")).toHaveCSS("background-color", limeByDay.backdrop);

  expect([...seen].sort()).toEqual([
    `Managing  your store and  orders: ${oceanByNight.backdrop}`,
    `Sign  in: ${limeByDay.backdrop}`,
  ]);
});

test("an Owner sets what new staff start with, and nobody else is offered it", async ({
  page,
  openOnAnotherDevice,
  addStaff,
}) => {
  await arriveAs(page, await addStaff());
  await page.goto("/appearance");

  await choose(page, "Default Theme Preset", "Ocean");
  await choose(page, "Default Corner Radius", "Square");
  expect(await look(page)).toEqual(limeByDay);
  const saveDefault = page.getByRole("button", { name: "Save for new staff" });
  await saveDefault.click();
  await expect(page.getByText("Saved. New Staff Members start with this look.")).toBeVisible();

  // A choice made while the last one is being saved is not called saved.
  const nextSave = await holdSaves(page);
  await saveDefault.click();
  const held = await nextSave();
  await choose(page, "Default Theme Preset", "Mono");
  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await held.continue();
  await saved;
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Not saved yet")).toBeVisible();
  await page.unrouteAll();
  await page.reload();
  expect(await look(page)).toEqual(limeByDay);
  const defaults = page.getByRole("group", { name: "Default Theme Preset" });
  await expect(defaults.getByRole("radio", { name: "Ocean" })).toBeChecked();

  const newcomer = await openOnAnotherDevice();
  await arriveAs(newcomer, await addStaff({ role: "admin", appearance: "the Store's default" }));
  expect(await look(newcomer)).toEqual({ ...oceanByNight, backdrop: "rgb(202, 226, 240)" });
  await newcomer.goto("/appearance");
  await expect(newcomer.getByRole("button", { name: "Save my look" })).toBeVisible();
  await expect(newcomer.getByRole("button", { name: "Save for new staff" })).toHaveCount(0);
});

test("signing out while previewing leaves the preview behind", async ({ page, addStaff }) => {
  const person = await addStaff();
  await arriveAs(page, person);
  await page.goto("/appearance");
  await chooseOceanByNight(page);

  await page.getByRole("button", { name: person.name }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();

  await expect(page).toHaveURL("/sign-in");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sign");
  await expect(page.locator("body")).toHaveCSS("background-color", limeByDay.backdrop);
});

test("leaving while the look is being saved keeps it on screen", async ({ page, addStaff }) => {
  await arriveAs(page, await addStaff());
  await page.goto("/appearance");
  await chooseOceanByNight(page);
  const nextSave = await holdSaves(page);

  await save(page);
  const held = await nextSave();
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Managing");
  expect(await look(page)).toEqual(oceanByNight);

  await held.continue();
  await page.unrouteAll();
  await page.waitForLoadState("networkidle");
  expect(await look(page)).toEqual(oceanByNight);
  await page.reload();
  expect(await look(page)).toEqual(oceanByNight);
});

test("a choice made while the last one is being saved is not called saved", async ({
  page,
  addStaff,
}) => {
  await arriveAs(page, await addStaff());
  await page.goto("/appearance");
  const nextSave = await holdSaves(page);

  await choose(page, "Theme Preset", "Ocean");
  await save(page);
  const ownLook = await nextSave();
  await choose(page, "Theme Preset", "Rose");
  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await ownLook.continue();
  await saved;
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Saved. This is your look")).toHaveCount(0);
  await expect(page.getByText("Not saved yet")).toBeVisible();
  await page.unrouteAll();
  await save(page);
  await expect(page.getByText("Saved. This is your look on every device.")).toBeVisible();
});

test("a mode that could not be saved does not undo the one chosen after it", async ({
  page,
  addStaff,
}) => {
  await arriveAs(page, await addStaff({ appearance: { mode: "light" } }));
  const nextSave = await holdSaves(page);
  const rail = page.getByRole("button", { name: "Light or dark" });

  await rail.click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  const first = await nextSave();
  await rail.click();
  await page.getByRole("menuitemradio", { name: "Same as device" }).click();
  await first.abort();
  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await (await nextSave()).continue();
  await saved;
  await page.waitForLoadState("networkidle");

  await rail.click();
  await expect(page.getByRole("menuitemradio", { name: "Same as device" })).toBeChecked();
});
