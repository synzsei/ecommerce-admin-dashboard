import { expect, type Page } from "@playwright/test";
import { gif, ofSize, png } from "../support/images";
import { arriveAs, test } from "../support/visitor";

const file = (name: string, bytes = png) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(bytes),
});

const images = (page: Page) => page.getByRole("list", { name: "Images" }).getByRole("listitem");

/** What the images are described as, in the order they are shown. */
const descriptions = (page: Page) =>
  images(page)
    .locator("img")
    .evaluateAll((found) => found.map((image) => image.getAttribute("alt")));

async function addImages(page: Page, ...names: string[]) {
  await page.getByLabel("Choose images").setInputFiles(names.map((name) => file(name)));
  await expect(page.getByText(/^Added \d images?\.$/)).toBeFocused();
}

async function describe(page: Page, number: number, description: string) {
  await page.getByRole("button", { name: `Describe Image ${number}` }).click();
  await page.getByRole("dialog").getByLabel("Description").fill(description);
  await page.getByRole("button", { name: "Save description" }).click();
  await expect(page.getByText(`Saved the description of Image ${number}.`)).toBeFocused();
}

/** Holds back what the page sends to the server until the function that this returns is called. */
async function holdChanges(page: Page) {
  let letThrough = () => {};
  const isLetThrough = new Promise<void>((resolve) => (letThrough = resolve));
  await page.route("**/products/*", async (route) => {
    if (route.request().method() === "POST") await isLetThrough;
    await route.continue();
  });
  return letThrough;
}

test("several images are uploaded together, and each that fails says why", async ({
  page,
  addStaff,
  addProducts,
}) => {
  const word = await addProducts(1);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/products?search=${word}`);
  await page.getByRole("link", { name: `${word} 01` }).click();
  await expect(page.getByText("No images yet.")).toBeVisible();

  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add images" }).click();
  const letThrough = await holdChanges(page);
  await (
    await choosing
  ).setFiles([
    file("front.png"),
    file("moving.gif", gif),
    file("huge.png", ofSize(4 * 1024 * 1024 + 1)),
    file("back.png"),
  ]);
  const progress = page.getByRole("meter", { name: "Uploading front.png" });
  await expect(progress).toHaveAttribute("aria-valuetext", "1 of 4");
  await expect(page.getByText("Uploading front.png, 1 of 4")).toBeAttached();
  letThrough();

  await expect(page.getByText("Added 2 of 4 images.")).toBeFocused();
  await expect(page.getByRole("list", { name: "Files that were not added" })).toHaveText(
    "moving.gif: Use a JPEG, PNG or WebP image.huge.png: Use an image of at most 4 MB.",
  );
  await expect(images(page)).toHaveCount(2);
  // Only an image that was really loaded has a size of its own.
  const main = images(page).locator("img").first();
  await expect.poll(() => main.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);

  const more = ["3", "4", "5", "6", "7", "8", "9"].map((number) => file(`${number}.png`));
  await page.getByLabel("Choose images").setInputFiles(more);
  await expect(page.getByText("Added 6 of 7 images.")).toBeFocused();
  await expect(page.getByRole("list", { name: "Files that were not added" })).toHaveText(
    "9.png: A Product can have at most 8 images.",
  );
  await expect(images(page)).toHaveCount(8);
  await expect(page.getByRole("button", { name: "Add images" })).toBeDisabled();

  const address = (await main.getAttribute("src"))!;
  await page.getByRole("button", { name: "Remove Image 1" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove image" }).click();
  await expect(page.getByText("Image 1 was removed.")).toBeFocused();
  await expect(images(page)).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Add images" })).toBeEnabled();
  expect((await page.request.get(address)).status()).toBe(404);
});

test("images are described, and reordered by keyboard and by dragging", async ({
  page,
  addStaff,
  addProducts,
}) => {
  test.slow();
  const word = await addProducts(1);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/products?search=${word}`);
  await page.getByRole("link", { name: `${word} 01` }).click();
  await addImages(page, "a.png", "b.png", "c.png");
  await describe(page, 1, "Front");
  await describe(page, 2, "Side");
  await describe(page, 3, "Back");
  expect(await descriptions(page)).toEqual(["Front", "Side", "Back"]);

  // Twice in a row, without waiting for the first to be saved.
  await page.getByRole("button", { name: "Move Image 3 earlier" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Move Image 2 earlier" })).toBeFocused();
  await expect(page.getByText("Image 3 is now 2 of 3.")).toBeAttached();
  await page.keyboard.press("Enter");
  // It cannot go further.
  await expect(page.getByRole("button", { name: "Move Image 1 later" })).toBeFocused();
  await expect.poll(() => descriptions(page)).toEqual(["Back", "Front", "Side"]);
  await page.waitForLoadState("networkidle");
  await page.reload();
  expect(await descriptions(page)).toEqual(["Back", "Front", "Side"]);

  const saved = page.waitForResponse((response) => response.request().method() === "POST");
  await images(page).nth(0).locator("img").dragTo(images(page).nth(2));
  await expect.poll(() => descriptions(page)).toEqual(["Front", "Side", "Back"]);
  await saved;
  await page.reload();
  expect(await descriptions(page)).toEqual(["Front", "Side", "Back"]);

  // The first stands for the Product in the list, and Support sees them all.
  const main = await images(page).locator("img").first().getAttribute("src");
  await page.context().clearCookies();
  await arriveAs(page, await addStaff({ role: "support" }));
  await page.goto(`/products?search=${word}`);
  await expect(page.getByRole("rowheader").locator("img")).toHaveAttribute("src", main!);
  await page.getByRole("link", { name: `${word} 01` }).click();
  await expect(images(page)).toHaveCount(3);
  expect(await descriptions(page)).toEqual(["Front", "Side", "Back"]);
  await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
});

test("a Variant is given one of the Product's images, and otherwise shows the main one", async ({
  page,
  addStaff,
  addProductWithOptions,
}) => {
  const path = await addProductWithOptions();
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(path);
  await expect(page.getByRole("rowheader").locator("img")).toHaveCount(0);
  await addImages(page, "a.png", "b.png");
  const [main, other] = await images(page)
    .locator("img")
    .evaluateAll((found) => found.map((image) => image.getAttribute("src")!));
  const shown = (name: string) => page.getByRole("rowheader", { name }).locator("img");
  await expect(shown("M, Red")).toHaveAttribute("src", main!);

  await page.getByRole("button", { name: "Edit M, Red" }).click();
  const dialog = page.getByRole("dialog", { name: "M, Red" });
  await expect(dialog.getByLabel("Whichever is the main one")).toBeChecked();
  await dialog.getByLabel("Image 2").check();
  await dialog.getByRole("button", { name: "Save Variant" }).click();
  await expect(page.getByText("Saved M, Red.")).toBeFocused();
  await expect(shown("M, Red")).toHaveAttribute("src", other!);
  await expect(shown("S, Red")).toHaveAttribute("src", main!);

  await page.getByRole("button", { name: "Remove Image 2" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "The Variant that has it will show the main image.",
  );
  await page.getByRole("button", { name: "Remove image" }).click();
  await expect(page.getByText("Image 2 was removed.")).toBeFocused();
  await expect(shown("M, Red")).toHaveAttribute("src", main!);
});

test("whoever goes on typing while images are uploaded is not interrupted", async ({
  page,
  addStaff,
  addProductWithOptions,
}) => {
  const path = await addProductWithOptions();
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(path);
  const letThrough = await holdChanges(page);

  await page.getByLabel("Choose images").setInputFiles([file("a.png"), file("b.png")]);
  await expect(page.getByRole("button", { name: "Uploading…" })).toBeVisible();
  await page.getByLabel("Description", { exact: true }).fill("Solid oak");
  letThrough();

  await expect(page.getByText("Added 2 images.").first()).toBeVisible();
  await expect(page.getByLabel("Description", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Description", { exact: true })).toHaveValue("Solid oak");
  // Told without the focus instead.
  await expect(page.getByRole("status").filter({ hasText: "Added 2 images." })).toBeAttached();
});

test("uploading stops when the session has ended", async ({
  page,
  addStaff,
  addProductWithOptions,
}) => {
  const path = await addProductWithOptions();
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(path);
  let changes = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") changes++;
  });
  // The browser still has a cookie, but for a session that is no more.
  const cookies = await page.context().cookies();
  await page.context().addCookies(cookies.map((cookie) => ({ ...cookie, value: "ended" })));

  await page
    .getByLabel("Choose images")
    .setInputFiles(["a", "b", "c", "d"].map((name) => file(`${name}.png`)));

  await expect(page).toHaveURL("/sign-in");
  await page.waitForLoadState("networkidle");
  expect(changes).toBe(1);
});

test("an order that someone else has changed is refused, and the reason goes once it works", async ({
  page,
  addStaff,
  addProductWithOptions,
  openOnAnotherDevice,
}) => {
  test.slow();
  const path = await addProductWithOptions();
  const person = await addStaff({ role: "manager" });
  await arriveAs(page, person);
  await page.goto(path);
  await addImages(page, "a.png", "b.png", "c.png");
  await describe(page, 1, "Front");
  await describe(page, 2, "Side");
  await describe(page, 3, "Back");
  const elsewhere = await openOnAnotherDevice();
  await arriveAs(elsewhere, person);
  await elsewhere.goto(path);
  const saved = elsewhere.waitForResponse((response) => response.request().method() === "POST");
  await elsewhere.getByRole("button", { name: "Move Image 3 earlier" }).click();
  await saved;

  const refusal = "The images have just changed, so their order was not. Try again.";
  await page.getByRole("button", { name: "Move Image 1 later" }).click();
  await expect(page.getByText(refusal)).toBeFocused();
  // As it was changed elsewhere.
  await expect.poll(() => descriptions(page)).toEqual(["Front", "Back", "Side"]);
  await expect(page.getByText("Image 1 is now 2 of 3.")).toHaveCount(0);

  await page.getByRole("button", { name: "Move Image 1 later" }).click();
  await expect.poll(() => descriptions(page)).toEqual(["Back", "Front", "Side"]);
  await expect(page.getByText(refusal)).toHaveCount(0);
});
