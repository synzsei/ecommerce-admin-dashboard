import { randomUUID } from "node:crypto";
import {
  expect,
  test as base,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";
import { like } from "drizzle-orm";
import { addStaffMember } from "@/operations/add-staff-member";
import { createCategory } from "@/operations/categories";
import { initialAppearance, type Appearance } from "@/operations/appearance";
import { createCustomer } from "@/operations/customers";
import { inviteStaffMember } from "@/operations/invitations";
import { changeAppearance } from "@/operations/own-appearance";
import { requestPasswordReset } from "@/operations/password-reset";
import { createProduct, getProduct } from "@/operations/products";
import type { Role } from "@/operations/roles";
import type { StaffMember } from "@/operations/staff-member";
import { startTwoFactorSetup, turnOnTwoFactor } from "@/operations/two-factor";
import { removeVariant } from "@/operations/variants";
import { connectToDatabase, type Database } from "@/server/db/database";
import { variant } from "@/server/db/schema";
import { readCode } from "./authenticator";
import { owner } from "./people";
import { databaseUrl } from "./postgres";
import { createClock, createStandIns } from "./stand-ins";
import { addCategory, addProduct, orderVariant, putOnSale, readToken, setOptions } from "./store";

type NewStaffMember = {
  role?: Role;
  /** What differs from Lime, Extra round and the device's mode, whatever the Store's default is. */
  appearance?: Partial<Appearance> | "the Store's default";
};

type Person = typeof owner;

const newPerson = (): Person => ({
  name: "Cleo Hart",
  email: `cleo-${randomUUID()}@fernway.test`,
  password: "yet another password",
});

/** The dashboard's database, at the real time, with stand-ins for the rest. */
const withStandIns = (db: Database) => ({
  db,
  ...createStandIns(),
  clock: createClock(new Date()),
});

/** Without an Invitation, which only the tests about Invitations need. */
function addDirectly(db: Database, person: Person & { role: Role }) {
  return db.transaction((tx) => addStaffMember({ ...withStandIns(db), db: tx }, person));
}

let visitors = 0;

/** A new address for each visit, because repeated sign-ins from one are limited. */
const visitFromNewAddress = (workerIndex: number) => ({
  "x-forwarded-for": `10.0.${workerIndex}.${++visitors}`,
});

export const test = base.extend<
  {
    addedStaff: Map<string, StaffMember>;
    addStaff: (person?: NewStaffMember) => Promise<Person>;
    invite: (role: Role) => Promise<{ email: string; path: string }>;
    askForReset: (person: Person) => Promise<string>;
    turnOnTwoFactor: (person: Person) => Promise<string>;
    addCategories: (count: number) => Promise<string>;
    addProducts: (count: number) => Promise<string>;
    addProductWithOptions: () => Promise<string>;
    addCustomer: () => Promise<{ id: string; name: string; email: string }>;
    findVariants: (word: string) => Promise<{ id: string; sku: string }[]>;
    stockUp: (variantId: string, quantity: number) => Promise<void>;
    order: (variantId: string) => Promise<number>;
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

  /** Whom addStaff added, by email. */
  addedStaff: async ({}, provide) => {
    await provide(new Map());
  },

  /** Adds a Staff Member for this test alone, whose choices no other test sees. */
  addStaff: async ({ db, addedStaff }, provide) => {
    await provide(async ({ role = "owner", appearance = {} } = {}) => {
      const person = newPerson();
      const added = await addDirectly(db, { ...person, role });
      addedStaff.set(person.email, added);
      if (appearance !== "the Store's default") {
        await changeAppearance(withStandIns(db), added, { ...initialAppearance, ...appearance });
      }
      return person;
    });
  },

  /** Invites someone new. Returns their address and the page that the emailed link leads to. */
  invite: async ({ db }, provide) => {
    await provide(async (role) => {
      const inviter = await addDirectly(db, { ...newPerson(), role: "owner" });
      const dependencies = withStandIns(db);
      const { email } = newPerson();
      await inviteStaffMember(dependencies, inviter, { email, role });
      return { email, path: `/invitation/${readToken(dependencies, email)}` };
    });
  },

  /** Makes signing in ask this person, from addStaff, for a code. Returns what their app scanned. */
  turnOnTwoFactor: async ({ db, addedStaff }, provide) => {
    await provide(async ({ email, password }) => {
      const dependencies = withStandIns(db);
      const actor = addedStaff.get(email)!;
      const { key, uri } = await startTwoFactorSetup(dependencies, actor);
      const code = readCode(uri, dependencies.clock.now());
      await turnOnTwoFactor(dependencies, actor, { key, code, password });
      return uri;
    });
  },

  /**
   * Adds Categories called "<word> 01" and so on. Returns the word, which no other test uses, so
   * that a search for it finds these alone.
   */
  addCategories: async ({ db }, provide) => {
    await provide(async (count) => {
      const creator = await addDirectly(db, { ...newPerson(), role: "owner" });
      const word = `Test-${randomUUID().slice(0, 8)}`;
      for (let number = 1; number <= count; number++) {
        const name = `${word} ${String(number).padStart(2, "0")}`;
        await createCategory(withStandIns(db), creator, name);
      }
      return word;
    });
  },

  /**
   * Adds Products called "<word> 01" and so on, with SKUs such as "<word>-01", for $10.00 each.
   * Returns the word, as addCategories does. They are in the Category "<word>".
   */
  addProducts: async ({ db }, provide) => {
    await provide(async (count) => {
      const dependencies = withStandIns(db);
      const creator = await addDirectly(db, { ...newPerson(), role: "owner" });
      const word = `Test-${randomUUID().slice(0, 8)}`;
      const categoryId = await addCategory(dependencies, creator, word);
      for (let index = 1; index <= count; index++) {
        const number = String(index).padStart(2, "0");
        await createProduct(dependencies, creator, {
          name: `${word} ${number}`,
          description: "",
          categoryId,
          sku: `${word}-${number}`,
          price: "10",
          compareAtPrice: "",
        });
      }
      return word;
    });
  },

  /**
   * Adds a Product in the Sizes S and M and the Colors Red and Blue, of which "M, Blue" was removed.
   * Returns the page that it is on.
   */
  addProductWithOptions: async ({ db }, provide) => {
    await provide(async () => {
      const dependencies = withStandIns(db);
      const creator = await addDirectly(db, { ...newPerson(), role: "owner" });
      const word = `Test-${randomUUID().slice(0, 8)}`;
      const categoryId = await addCategory(dependencies, creator, word);
      const id = await addProduct(dependencies, creator, { name: word, categoryId });
      await setOptions(dependencies, creator, id, { Size: ["S", "M"], Color: ["Red", "Blue"] });
      const { variants } = (await getProduct(dependencies, creator, id))!;
      const last = variants.find(({ name }) => name === "M, Blue")!;
      await removeVariant(dependencies, creator, id, last.id);
      return `/products/${id}`;
    });
  },

  /** Adds a Customer with a name and email address of their own, a phone number and an address. */
  addCustomer: async ({ db }, provide) => {
    await provide(async () => {
      const creator = await addDirectly(db, { ...newPerson(), role: "owner" });
      const word = `Test-${randomUUID().slice(0, 8)}`;
      const details = { name: `${word} Reyes`, email: `${word}@example.com`.toLowerCase() };
      const id = await createCustomer(withStandIns(db), creator, {
        ...details,
        phone: "+1 (555) 010-0199",
        address: "1 Fern Way\nPortland, OR 97201",
      });
      return { id, ...details };
    });
  },

  /** The Variants of what addProducts added, in the order of their numbers. */
  findVariants: async ({ db }, provide) => {
    await provide((word) =>
      db
        .select({ id: variant.id, sku: variant.sku })
        .from(variant)
        .where(like(variant.sku, `${word}-%`))
        .orderBy(variant.sku),
    );
  },

  /** Puts a Variant on sale, with this much more in stock. */
  stockUp: async ({ db }, provide) => {
    await provide(async (variantId, quantity) => {
      const creator = await addDirectly(db, { ...newPerson(), role: "owner" });
      await putOnSale(withStandIns(db), creator, variantId, quantity);
    });
  },

  /**
   * Orders one of a Variant, for a Customer called Bo Reyes. It is put on sale and in stock first.
   * Returns the number of the Order.
   */
  order: async ({ db }, provide) => {
    await provide(async (variantId) => {
      const creator = await addDirectly(db, { ...newPerson(), role: "owner" });
      return orderVariant(withStandIns(db), creator, variantId);
    });
  },

  /** Emails this person a link to reset their password. Returns the page that it leads to. */
  askForReset: async ({ db }, provide) => {
    await provide(async ({ email }) => {
      const dependencies = withStandIns(db);
      await requestPasswordReset(dependencies, email);
      return `/reset-password/${readToken(dependencies, email)}`;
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
export const pagePaths = [
  "/",
  "/profile",
  "/appearance",
  "/roles",
  "/orders",
  "/orders/new",
  "/products",
  "/products/new",
  "/inventory",
  "/categories",
  "/customers",
  "/customers/new",
  "/staff",
  "/activity",
  "/settings",
  "/building-blocks",
  "/no-such-page",
];
