import { and, asc, desc, eq, gte, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { presetNames, radiusNames, type DefaultAppearance } from "./appearance";
import type { Dependencies } from "./dependencies";
import { readStore } from "./get-store";
import { requirePermission } from "./permissions";
import { productStatusNames, type ProductStatus } from "./product-status";
import { formatCount, formatDifference } from "./quantity";
import { RefusedError } from "./refused-error";
import { roleNames, type Role } from "./roles";
import type { StaffMember } from "./staff-member";
import type { Transaction } from "@/server/db/database";
import { activity, customer, staffMember } from "@/server/db/schema";

/** The Store Settings that are typed or chosen, as entries call them. */
const settingNames = {
  name: "Store's name",
  email: "Store's email address",
  phone: "Store's phone number",
  address: "Store's address",
  currency: "currency",
  timeZone: "time zone",
  taxRate: "tax rate",
  shippingFee: "shipping fee",
  lowStockThreshold: "low-stock threshold",
  salesTarget: "Sales Target",
};
export type Setting = keyof typeof settingNames;
export const settings = Object.keys(settingNames) as Setting[];

/** What can change about a Product or Variant and is short enough to repeat, as entries call it. */
const productDetailNames = {
  categoryId: "Category",
  sku: "SKU",
  price: "price",
  compareAtPrice: '"compare at" price',
  lowStockThreshold: "low-stock threshold",
};
type ProductDetail = keyof typeof productDetailNames;

/** What can change about a Customer, as entries call it. */
const customerDetailNames = {
  name: "name",
  email: "email address",
  phone: "phone number",
  address: "address",
};
type CustomerDetail = keyof typeof customerDetailNames;
export const customerDetails = Object.keys(customerDetailNames) as CustomerDetail[];

/**
 * Everything the Activity Log can hold. Entries stay as they were written, so a kind that was ever
 * used must keep its shape. Refer to a Staff Member or Customer by id, never by name: names change,
 * and an Anonymized Customer's has to disappear from here too.
 */
export type Activity =
  | { kind: "role-changed"; staffMemberId: string; from: Role; to: Role }
  | { kind: "deactivated"; staffMemberId: string }
  | { kind: "reactivated"; staffMemberId: string }
  | { kind: "invitation-sent"; email: string; role: Role }
  | { kind: "invitation-resent"; email: string }
  | { kind: "invitation-revoked"; email: string }
  | { kind: "invitation-accepted"; role: Role }
  | ({ kind: "default-appearance-changed" } & DefaultAppearance)
  /** In words such as "$4.90", because the currency may be another by the time it is read. */
  | { kind: "setting-changed"; setting: Setting; from: string | null; to: string | null }
  | { kind: "logo-changed" }
  | { kind: "logo-removed" }
  | { kind: "category-created"; name: string }
  | { kind: "category-renamed"; from: string; to: string }
  | { kind: "category-deleted"; name: string }
  | { kind: "product-created"; name: string }
  | { kind: "product-renamed"; from: string; to: string }
  | { kind: "product-description-changed"; name: string }
  /** In words such as "$4.90", as with settings, and a Category by its name. */
  | {
      kind: "product-changed";
      name: string;
      detail: ProductDetail;
      from: string | null;
      to: string | null;
    }
  | { kind: "product-status-changed"; name: string; from: ProductStatus; to: ProductStatus }
  /** With the stock that it still had, if any, because its Stock Movements go too. */
  | { kind: "product-deleted"; name: string; stock?: number }
  | { kind: "product-image-added"; name: string }
  | { kind: "product-image-removed"; name: string }
  | { kind: "product-image-described"; name: string }
  | { kind: "product-images-reordered"; name: string }
  | { kind: "option-added"; name: string; option: string; values: string[] }
  | { kind: "option-renamed"; name: string; from: string; to: string }
  | { kind: "option-removed"; name: string; option: string }
  | { kind: "options-reordered"; name: string }
  | { kind: "option-value-added"; name: string; option: string; value: string }
  | { kind: "option-value-renamed"; name: string; option: string; from: string; to: string }
  | { kind: "option-value-removed"; name: string; option: string; value: string }
  | { kind: "option-values-reordered"; name: string; option: string }
  /** The name of a Variant includes that of its Product, as in "T-shirt, M, Blue". */
  | {
      kind: "variant-changed";
      name: string;
      detail: Exclude<ProductDetail, "categoryId">;
      from: string | null;
      to: string | null;
    }
  | { kind: "variant-added"; name: string }
  /** With its stock, as when a Product is deleted. */
  | { kind: "variant-removed"; name: string; stock?: number }
  | { kind: "variant-put-on-sale"; name: string }
  | { kind: "variant-taken-off-sale"; name: string }
  | { kind: "variant-image-changed"; name: string }
  | { kind: "variant-image-removed"; name: string }
  /** Named like a Variant, or without Options, like the Product. */
  | {
      kind: "stock-moved";
      name: string;
      reason: "restock" | "correction" | "damage";
      /** Below 0 for what went. */
      quantity: number;
    }
  | { kind: "customer-created"; customerId: string }
  /** Without what it was or became, which would stay here once the Customer is Anonymized. */
  | { kind: "customer-changed"; customerId: string; detail: CustomerDetail };

const list = new Intl.ListFormat("en");

function describeChange(name: string, from: string | null, to: string | null) {
  if (from === null) return `Set the ${name} to ${to}`;
  if (to === null) return `Removed the ${name}, which was ${from}`;
  return `Changed the ${name} from ${from} to ${to}`;
}

const describeLostStock = ({ stock }: { stock?: number }) =>
  stock ? `, with a stock of ${formatCount(stock)}` : "";

function describeMovement({ name, reason, quantity }: Extract<Activity, { kind: "stock-moved" }>) {
  switch (reason) {
    case "restock":
      return `Restocked ${name} with ${formatCount(quantity)}`;
    case "damage":
      return `Recorded damage to ${formatCount(-quantity)} of ${name}`;
    case "correction":
      return `Corrected the stock of ${name} by ${formatDifference(quantity)}`;
  }
}

/** What happened, in words. The person is the Staff Member or Customer it is about, if any. */
function describe(what: Activity, person: string | null) {
  switch (what.kind) {
    case "role-changed":
      return `Changed the Role of ${person} from ${roleNames[what.from]} to ${roleNames[what.to]}`;
    case "deactivated":
      return `Deactivated ${person}`;
    case "reactivated":
      return `Reactivated ${person}`;
    case "invitation-sent":
      return `Invited ${what.email} to join as ${roleNames[what.role]}`;
    case "invitation-resent":
      return `Resent the Invitation to ${what.email}`;
    case "invitation-revoked":
      return `Revoked the Invitation to ${what.email}`;
    case "invitation-accepted":
      return `Accepted an Invitation and joined as ${roleNames[what.role]}`;
    case "default-appearance-changed":
      return `Changed the look for new staff to ${presetNames[what.preset]} with ${radiusNames[what.radius]} corners`;
    case "setting-changed":
      return describeChange(settingNames[what.setting], what.from, what.to);
    case "logo-changed":
      return "Changed the Store's logo";
    case "logo-removed":
      return "Removed the Store's logo";
    case "category-created":
      return `Created the Category ${what.name}`;
    case "category-renamed":
      return `Renamed the Category ${what.from} to ${what.to}`;
    case "category-deleted":
      return `Deleted the Category ${what.name}`;
    case "product-created":
      return `Created the Product ${what.name}`;
    case "product-renamed":
      return `Renamed the Product ${what.from} to ${what.to}`;
    case "product-description-changed":
      return `Changed the description of ${what.name}`;
    case "product-changed":
    case "variant-changed": {
      const changed = `${productDetailNames[what.detail]} of ${what.name}`;
      return describeChange(changed, what.from, what.to);
    }
    case "product-status-changed":
      return `Changed the Product Status of ${what.name} from ${productStatusNames[what.from]} to ${productStatusNames[what.to]}`;
    case "product-deleted":
      return `Deleted the Product ${what.name}${describeLostStock(what)}`;
    case "product-image-added":
      return `Added an image to ${what.name}`;
    case "product-image-removed":
      return `Removed an image from ${what.name}`;
    case "product-image-described":
      return `Changed the description of an image of ${what.name}`;
    case "product-images-reordered":
      return `Reordered the images of ${what.name}`;
    case "option-added":
      return `Added the Option ${what.option} to ${what.name}, with ${list.format(what.values)}`;
    case "option-renamed":
      return `Renamed the Option ${what.from} of ${what.name} to ${what.to}`;
    case "option-removed":
      return `Removed the Option ${what.option} from ${what.name}`;
    case "options-reordered":
      return `Reordered the Options of ${what.name}`;
    case "option-value-added":
      return `Added ${what.value} to the Option ${what.option} of ${what.name}`;
    case "option-value-renamed":
      return `Renamed ${what.from} to ${what.to} in the Option ${what.option} of ${what.name}`;
    case "option-value-removed":
      return `Removed ${what.value} from the Option ${what.option} of ${what.name}`;
    case "option-values-reordered":
      return `Reordered the values of the Option ${what.option} of ${what.name}`;
    case "variant-added":
      return `Added the Variant ${what.name}`;
    case "variant-removed":
      return `Removed the Variant ${what.name}${describeLostStock(what)}`;
    case "variant-put-on-sale":
      return `Put ${what.name} on sale`;
    case "variant-taken-off-sale":
      return `Took ${what.name} off sale`;
    case "variant-image-changed":
      return `Changed the image of ${what.name}`;
    case "variant-image-removed":
      return `Removed the image of its own from ${what.name}`;
    case "stock-moved":
      return describeMovement(what);
    case "customer-created":
      return `Created the Customer ${person}`;
    case "customer-changed":
      return `Changed the ${customerDetailNames[what.detail]} of the Customer ${person}`;
  }
}

/**
 * Adds an entry to the Activity Log. Every operation by which a Staff Member changes the Store calls
 * this, in the transaction that makes the change, so that both are saved or neither is.
 * It refuses, and so undoes the change, if the Staff Member was deactivated or given another Role
 * since their request began. A change to a Staff Member therefore comes after it: they may be
 * changing themselves.
 */
export async function recordActivity(
  { db, clock }: Pick<Dependencies, "clock"> & { db: Transaction },
  actor: Pick<StaffMember, "id" | "role">,
  what: Activity,
) {
  // The lock makes this wait for anyone who is just changing them, and them for this.
  const [current] = await db
    .select({ role: staffMember.role, deactivatedAt: staffMember.deactivatedAt })
    .from(staffMember)
    .where(eq(staffMember.id, actor.id))
    .for("share");
  if (current?.role !== actor.role || current.deactivatedAt) {
    throw new RefusedError("Your access has just changed, so this was not done.");
  }
  await db.insert(activity).values({ at: clock.now(), staffMemberId: actor.id, what });
}

const ENTRIES_PER_PAGE = 25;

/** A day such as 2026-03-10. Postgres knows no year 0. */
const dayInput = z.iso.date().refine((day) => day >= "0001");

export const activityFilterInput = z.object({
  /** Who made the change. */
  staffMemberId: z.string().min(1).optional(),
  /** The first and last day to include, in the Store's time zone. */
  from: dayInput.optional(),
  to: dayInput.optional(),
  page: z.int().min(1).optional(),
});

export type ActivityFilter = z.infer<typeof activityFilterInput>;

/** The moment a day of the Store begins, or one that many days later. */
const startOf = (timeZone: string, day: string, daysLater = 0) =>
  sql`(${day}::date + ${daysLater}::int)::timestamp at time zone ${timeZone}`;

/** What Staff Members changed, the latest first. */
export async function listActivity(
  { db }: Dependencies,
  actor: StaffMember,
  filter: ActivityFilter = {},
) {
  requirePermission(actor, "activity:view");
  const { staffMemberId, from, to, page = 1 } = activityFilterInput.parse(filter);
  const { timeZone } = await readStore(db);
  const person = alias(staffMember, "person");
  const found = await db
    .select({
      id: activity.id,
      at: activity.at,
      by: staffMember.name,
      what: activity.what,
      person: sql<string | null>`coalesce(${person.name}, ${customer.name})`,
    })
    .from(activity)
    .innerJoin(staffMember, eq(staffMember.id, activity.staffMemberId))
    .leftJoin(person, eq(person.id, sql`${activity.what} ->> 'staffMemberId'`))
    .leftJoin(customer, eq(customer.id, sql`${activity.what} ->> 'customerId'`))
    .where(
      and(
        staffMemberId ? eq(activity.staffMemberId, staffMemberId) : undefined,
        from ? gte(activity.at, startOf(timeZone, from)) : undefined,
        to ? lt(activity.at, startOf(timeZone, to, 1)) : undefined,
      ),
    )
    .orderBy(desc(activity.at), desc(activity.id))
    // One more than fits, to know whether there are older ones.
    .limit(ENTRIES_PER_PAGE + 1)
    .offset((page - 1) * ENTRIES_PER_PAGE);

  return {
    entries: found.slice(0, ENTRIES_PER_PAGE).map(({ what, person, ...entry }) => ({
      ...entry,
      description: describe(what, person),
    })),
    hasOlder: found.length > ENTRIES_PER_PAGE,
  };
}

/** Everyone the Activity Log can be narrowed to, by name. */
export async function listActivityPeople({ db }: Dependencies, actor: StaffMember) {
  requirePermission(actor, "activity:view");
  return db
    .select({ id: staffMember.id, name: staffMember.name, email: staffMember.email })
    .from(staffMember)
    .orderBy(asc(sql`lower(${staffMember.name})`), staffMember.email);
}
