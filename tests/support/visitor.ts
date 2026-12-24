import { expect, test as base, type Page } from "@playwright/test";
import { owner } from "./people";

let visitors = 0;

/** Each test visits from its own address, because repeated sign-ins from one are limited. */
export const test = base.extend({
  extraHTTPHeaders: async ({}, provide, { workerIndex }) => {
    await provide({ "x-forwarded-for": `10.0.${workerIndex}.${++visitors}` });
  },
});

export async function signIn(page: Page, { email, password }: { email: string; password: string }) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Signs in as the Owner and waits until the dashboard has opened. */
export async function arriveAsOwner(page: Page) {
  await signIn(page, owner);
  await expect(page).toHaveURL("/");
}

/** Every kind of page there is to a signed-in Staff Member. Add new ones here. */
export const pagePaths = ["/", "/profile", "/building-blocks", "/no-such-page"];
