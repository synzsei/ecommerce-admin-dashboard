import { expect, type Page } from "@playwright/test";
import { ofSize, png } from "../support/images";
import { arriveAs, signIn, test } from "../support/visitor";

const railPhoto = (page: Page, name: string) =>
  page.getByRole("banner").getByRole("button", { name }).locator("img");

test("a new name and photo show in the rail, and the photo can be removed again", async ({
  page,
  addStaff,
}) => {
  const person = await addStaff({ role: "support" });
  await arriveAs(page, person);
  await page.goto("/profile");

  await page.getByLabel("Your name").fill("Cleo Lindqvist");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Your name was changed.")).toBeFocused();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Signed in as Cleo Lindqvist");
  await expect(
    page.getByRole("banner").getByRole("button", { name: "Cleo Lindqvist" }),
  ).toBeVisible();

  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add a photo" }).click();
  await (
    await choosing
  ).setFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(png) });
  await expect(page.getByText("Your photo was changed.")).toBeFocused();
  const photo = railPhoto(page, "Cleo Lindqvist");
  // Only an image that was really loaded has a size of its own.
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  const address = (await photo.getAttribute("src"))!;

  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByText("Your photo was removed.")).toBeFocused();
  await expect(photo).toHaveCount(0);
  expect((await page.request.get(address)).status()).toBe(404);
});

test("a photo that is too large is refused with the reason, also just past the limit", async ({
  page,
  addStaff,
}) => {
  await arriveAs(page, await addStaff());
  await page.goto("/profile");

  const photo = page.getByLabel("Photo", { exact: true });
  await photo.setInputFiles({
    name: "large.png",
    mimeType: "image/png",
    buffer: Buffer.from(ofSize(4 * 1024 * 1024 + 1)),
  });
  await expect(page.getByText("Use an image of at most 4 MB.")).toBeFocused();

  // The largest there may be gets through to the server.
  await photo.setInputFiles({
    name: "just-right.png",
    mimeType: "image/png",
    buffer: Buffer.from(ofSize(4 * 1024 * 1024)),
  });
  await expect(page.getByText("Your photo was changed.")).toBeFocused();
});

test("changing the password signs out the other device, and any session can be ended", async ({
  page,
  addStaff,
  openOnAnotherDevice,
}) => {
  const person = await addStaff();
  const password = "a password of my own";
  await arriveAs(page, person);
  const elsewhere = await openOnAnotherDevice();
  await arriveAs(elsewhere, person);

  await page.goto("/profile");
  await expect(page.getByRole("button", { name: /^End/ })).toHaveCount(2);
  await page.getByLabel("Current password").fill("not my password");
  await page.getByLabel("New password").fill(password);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That is not your current password.")).toBeFocused();

  await page.getByLabel("Current password").fill(person.password);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your password was changed.")).toBeFocused();
  await expect(page.getByRole("button", { name: /^End/ })).toHaveCount(1);
  await elsewhere.goto("/profile");
  await expect(elsewhere).toHaveURL("/sign-in");

  await arriveAs(elsewhere, { ...person, password });
  await page.reload();
  const other = page.getByRole("listitem").filter({ hasText: "Last used just now" });
  await expect(other).toContainText("Chrome on");
  await other.getByRole("button", { name: /^End/ }).click();
  await expect(page.getByText(/^The session in Chrome on .* was ended\.$/)).toBeFocused();
  await elsewhere.goto("/");
  await expect(elsewhere).toHaveURL("/sign-in");

  await page.getByRole("button", { name: /^End/ }).click();
  await expect(page).toHaveURL("/sign-in");
});

test("a forgotten password is reset through the emailed link", async ({
  page,
  addStaff,
  askForReset,
}) => {
  const person = await addStaff();
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page).toHaveURL("/forgot-password");

  for (const email of ["nobody@fernway.test", "someone.else@fernway.test"]) {
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send me a link" }).click();
    await expect(page.getByText(`If ${email} belongs to a Staff Member`)).toBeFocused();
  }

  const path = await askForReset(person);
  await page.goto(path);
  await expect(page.getByLabel("Email")).toHaveValue(person.email);
  await page.getByLabel("New password").fill("a password of my own");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Your password was changed")).toBeVisible();

  await page.goto(path);
  await expect(page.getByText("This is not a link we know.")).toBeVisible();

  await signIn(page, person);
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
  await arriveAs(page, { ...person, password: "a password of my own" });
});
