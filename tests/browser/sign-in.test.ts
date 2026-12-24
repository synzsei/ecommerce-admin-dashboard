import { expect, test as base, type Page } from "@playwright/test";
import { owner, latecomer } from "../support/people";

let visitors = 0;

/** Each test visits from its own address, because repeated sign-ins from one are limited. */
const test = base.extend({
  extraHTTPHeaders: async ({}, provide, { workerIndex }) => {
    await provide({ "x-forwarded-for": `10.0.${workerIndex}.${++visitors}` });
  },
});

async function signIn(page: Page, { email, password }: { email: string; password: string }) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("the Owner signs in, is greeted in the Store, and signs out", async ({ page }) => {
  await signIn(page, owner);

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Hello, Ada Park" })).toBeVisible();
  await expect(page.getByText("Fernway", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/sign-in");

  await page.goto("/");
  await expect(page).toHaveURL("/sign-in");
});

test("a failed sign-in does not reveal whether the email exists", async ({ page }) => {
  const refusal = page.getByRole("alert").filter({ hasText: /./ });

  await signIn(page, { ...owner, password: "wrong password" });
  await expect(refusal).toHaveText("The email or password is incorrect.");

  await signIn(page, { ...owner, email: "nobody@fernway.test" });
  await expect(refusal).toHaveText("The email or password is incorrect.");
  await expect(page).toHaveURL("/sign-in");
});

for (const path of ["/", "/no-such-page"]) {
  test(`a signed-out visitor to ${path} is sent to sign-in`, async ({ page }) => {
    await page.goto(path);

    await expect(page).toHaveURL("/sign-in");
  });
}

test("a tampered session is sent to sign-in too", async ({ page, context }) => {
  await signIn(page, owner);
  await expect(page).toHaveURL("/");
  const cookies = await context.cookies();
  await context.addCookies(cookies.map((cookie) => ({ ...cookie, value: "made-up.signature" })));

  await page.goto("/");

  await expect(page).toHaveURL("/sign-in");
});

test("nobody can sign up", async ({ page, request, baseURL }) => {
  const stranger = { name: "Stranger", email: "stranger@test.test", password: "a long password" };

  await page.goto("/sign-in");
  await expect(page.getByText(/sign up|register|create an? account/i)).toHaveCount(0);

  const response = await request.post("/api/auth/sign-up/email", {
    data: stranger,
    headers: { origin: baseURL! },
  });
  expect(response.ok()).toBe(false);

  await signIn(page, stranger);
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
});

test("running the setup script again does not add a second Owner", async ({ page }) => {
  await signIn(page, latecomer);

  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
});

test("the auth endpoints offer nothing that bypasses store operations", async ({
  page,
  baseURL,
}) => {
  await signIn(page, owner);
  await expect(page).toHaveURL("/");

  const response = await page.request.post("/api/auth/update-user", {
    data: { image: "https://images.test/changed" },
    headers: { origin: baseURL! },
  });

  expect(response.status()).toBe(404);
});
