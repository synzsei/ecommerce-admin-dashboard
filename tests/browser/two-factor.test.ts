import { expect, type Page } from "@playwright/test";
import { arriveAs, signIn, test } from "../support/visitor";
import { readCode, uriOf } from "../support/authenticator";

const alert = (page: Page) => page.getByRole("alert").filter({ hasText: /./ });

test("two-factor is set up with an app, asked for when signing in, and turned off again", async ({
  page,
  addStaff,
  openOnAnotherDevice,
}) => {
  test.slow();
  const person = await addStaff({ role: "support" });
  await arriveAs(page, person);
  await page.goto("/profile");
  const card = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Two-factor sign-in" }),
  });

  await card.getByRole("button", { name: "Set up" }).click();
  await expect(card.getByRole("img", { name: /QR code/ })).toBeVisible();
  const uri = uriOf((await card.getByText(/^([A-Z2-7]{4} ?){8}$/).textContent())!);
  const now = () => readCode(uri, new Date());
  await card.getByLabel("Code from the app").fill(readCode(uri, new Date(0)));
  await card.getByLabel("Your password").fill(person.password);
  await card.getByRole("button", { name: "Turn on" }).click();
  await expect(card.getByText(/^That code is not right\./)).toBeFocused();

  await card.getByLabel("Code from the app").fill(now());
  await card.getByRole("button", { name: "Turn on" }).click();
  await expect(card.getByText("Two-factor sign-in is on.")).toBeFocused();
  const backupCodes = await card.getByRole("listitem").allTextContents();
  expect(backupCodes).toHaveLength(10);
  await card.getByRole("button", { name: "I have saved them" }).click();
  await page.reload();
  await expect(card.getByRole("button", { name: "Turn off" })).toBeVisible();
  await expect(card.getByRole("listitem")).toHaveCount(0);

  const elsewhere = await openOnAnotherDevice();
  await signIn(elsewhere, person);
  const code = elsewhere.getByLabel("Code from your authenticator app");
  await expect(code).toBeFocused();
  // Nothing opens yet.
  await elsewhere.goto("/profile");
  await expect(elsewhere).toHaveURL("/sign-in");

  await signIn(elsewhere, person);
  await code.fill(readCode(uri, new Date(0)));
  await elsewhere.getByRole("button", { name: "Continue" }).click();
  await expect(alert(elsewhere)).toHaveText("That code is not right.");
  await code.fill(now());
  await elsewhere.getByRole("button", { name: "Continue" }).click();
  await expect(elsewhere).toHaveURL("/");

  const withoutApp = await openOnAnotherDevice();
  await signIn(withoutApp, person);
  await withoutApp.getByRole("button", { name: "Use a backup code" }).click();
  await withoutApp.getByLabel("Backup code").fill(` ${backupCodes[0]!.toUpperCase()} `);
  await withoutApp.getByRole("button", { name: "Continue" }).click();
  await expect(withoutApp).toHaveURL("/");

  await card.getByRole("button", { name: "Make new backup codes" }).click();
  await card.getByLabel("Your password").fill("not my password");
  await card.getByRole("button", { name: "Make new backup codes" }).click();
  await expect(card.getByText("That is not your current password.")).toBeFocused();
  await card.getByLabel("Your password").fill(person.password);
  await card.getByRole("button", { name: "Make new backup codes" }).click();
  await expect(card.getByRole("listitem")).toHaveCount(10);
  expect(await card.getByRole("listitem").allTextContents()).not.toContain(backupCodes[1]);
  await card.getByRole("button", { name: "I have saved them" }).click();

  await card.getByRole("button", { name: "Turn off" }).click();
  await card.getByLabel("Your password").fill(person.password);
  await card.getByRole("button", { name: "Turn off" }).click();
  await expect(card.getByText("Two-factor sign-in is off.")).toBeFocused();
  await arriveAs(await openOnAnotherDevice(), person);
});

test("repeated wrong codes are slowed down", async ({ page, addStaff, turnOnTwoFactor }) => {
  const person = await addStaff();
  await turnOnTwoFactor(person);
  await signIn(page, person);

  for (const problem of [
    "That code is not right.",
    "That code is not right.",
    "That code is not right.",
    "Too many attempts. Wait a moment, then try again.",
  ]) {
    await page.getByLabel("Code from your authenticator app").fill("not a code");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(alert(page)).toHaveText(problem);
    await expect(page.getByRole("button", { name: "Continue" })).toBeEnabled();
  }
});

test("whoever takes too long over their code starts over", async ({
  page,
  context,
  addStaff,
  turnOnTwoFactor,
}) => {
  const person = await addStaff();
  const uri = await turnOnTwoFactor(person);
  await signIn(page, person);
  await expect(page.getByLabel("Code from your authenticator app")).toBeVisible();

  // Once its time is up, the browser forgets that the password was accepted.
  await context.clearCookies();
  await page.getByLabel("Code from your authenticator app").fill(readCode(uri, new Date()));
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(alert(page)).toHaveText("That took too long. Enter your password again.");
  await expect(page.getByLabel("Email")).toHaveValue(person.email);
});
