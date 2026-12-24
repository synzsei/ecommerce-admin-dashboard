import { randomUUID } from "node:crypto";
import {
  expect,
  test as base,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";
import { addStaffMember } from "@/operations/add-staff-member";
import { initialAppearance, type Appearance } from "@/operations/appearance";
import { changeAppearance } from "@/operations/own-appearance";
import type { StaffMember } from "@/operations/staff-member";
import { connectToDatabase, type Database } from "@/server/db/database";
import { owner } from "./people";
import { databaseUrl } from "./postgres";
import { createClock, createImageStorage, createInbox } from "./stand-ins";

type NewStaffMember = {
  role?: StaffMember["role"];
  /** What differs from Lime, Extra round and the device's mode, whatever the Store's default is. */
  appearance?: Partial<Appearance> | "the Store's default";
};

type Person = typeof owner;

let visitors = 0;

/** A new address for each visit, because repeated sign-ins from one are limited. */
const visitFromNewAddress = (workerIndex: number) => ({
  "x-forwarded-for": `10.0.${workerIndex}.${++visitors}`,
});

export const test = base.extend<
  {
    addStaff: (person?: NewStaffMember) => Promise<Person>;
    openOnAnotherDevice: (options?: BrowserContextOptions) => Promise<Page>;
  },
  { db: Database }
>({
  extraHTTPHeaders: async ({}, provide, { workerIndex }) => {
    await provide(visitFromNewAddress(workerIndex));
  },

  /** An empty page in a browser that shares nothing with the test's own. */
  openOnAnotherDevice: async ({ browser }, provide, { workerIndex }) => {
    const contexts: BrowserContext[] = [];
    await provide(async (options) => {
      const context = await browser.newContext({
        extraHTTPHeaders: visitFromNewAddress(workerIndex),
        ...options,
      });
      contexts.push(context);
      return context.newPage();
    });
    await Promise.all(contexts.map((context) => context.close()));
  },

  db: [
    async ({}, provide) => {
      const db = connectToDatabase(databaseUrl(process.env.DASHBOARD_DATABASE!));
      await provide(db);
      await db.$client.end();
    },
    { scope: "worker" },
  ],

  /** Adds a Staff Member for this test alone, whose choices no other test sees. */
  addStaff: async ({ db }, provide) => {
    await provide(async ({ role = "owner", appearance = {} } = {}) => {
      const clock = createClock(new Date());
      const person = {
        name: "Cleo Hart",
        email: `cleo-${randomUUID()}@fernway.test`,
        password: "yet another password",
      };
      const added = await db.transaction((tx) =>
        addStaffMember({ db: tx, clock }, { ...person, role }),
      );
      if (appearance !== "the Store's default") {
        await changeAppearance(
          { db, clock, email: createInbox(), images: createImageStorage() },
          added,
          { ...initialAppearance, ...appearance },
        );
      }
      return person;
    });
  },
});

export async function signIn(page: Page, { email, password }: { email: string; password: string }) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Signs in and waits until the dashboard has opened. */
export async function arriveAs(page: Page, person: Person) {
  await signIn(page, person);
  await expect(page).toHaveURL("/");
}

/** Arrives as the Owner that tests share. One that changes anything about them needs its own. */
export async function arriveAsOwner(page: Page) {
  await arriveAs(page, owner);
}

/** Every kind of page there is to a signed-in Staff Member. Add new ones here. */
export const pagePaths = ["/", "/profile", "/appearance", "/building-blocks", "/no-such-page"];
