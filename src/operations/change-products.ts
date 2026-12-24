import { asc, eq, exists, sql } from "drizzle-orm";
import { z } from "zod";
import { recordActivity, type Activity } from "./activity";
import { explainConstraint } from "./broken-constraint";
import { combinationKey, combine, nameCombination, type Option } from "./combinations";
import type { Dependencies } from "./dependencies";
import { amountInput, formatMoney, type Currency } from "./money";
import { requirePermission } from "./permissions";
import { RefusedError } from "./refused-error";
import type { StaffMember } from "./staff-member";
import { optional, tidyText } from "./text-input";
import type { Transaction } from "@/server/db/database";
import {
  category,
  optionValue,
  orderLine,
  product,
  productOption,
  variant,
  variantValue,
} from "@/server/db/schema";

/*
 * What the operations on Products and on their Variants share.
 */

export const MAX_SKU_LENGTH = 60;

/** What belongs to a Variant, as typed into a form. */
export const variantFields = {
  sku: tidyText.pipe(
    z
      .string()
      .min(1, "Enter a SKU.")
      .max(MAX_SKU_LENGTH, `Use at most ${MAX_SKU_LENGTH} characters for the SKU.`),
  ),
  price: amountInput("a price"),
  compareAtPrice: optional(amountInput('a "compare at" price')),
};

async function readOptions(db: Transaction, productId: string) {
  const rows = await db
    .select({
      id: productOption.id,
      name: productOption.name,
      value: { id: optionValue.id, name: optionValue.name },
    })
    .from(productOption)
    .innerJoin(optionValue, eq(optionValue.optionId, productOption.id))
    .where(eq(productOption.productId, productId))
    .orderBy(asc(productOption.position), asc(optionValue.position));
  const options: Option[] = [];
  for (const { value, ...option } of rows) {
    if (options.at(-1)?.id !== option.id) options.push({ ...option, values: [] });
    options.at(-1)!.values.push(value);
  }
  return options;
}

/** The Variants of a Product, in the order of its Options and their values. */
async function readVariants(db: Transaction, productId: string, options: Option[]) {
  const rows = await db
    .select({
      id: variant.id,
      sku: variant.sku,
      price: variant.price,
      compareAtPrice: variant.compareAtPrice,
      isOnSale: variant.isOnSale,
      /** Whether it ever was, in which case it cannot be removed. */
      isOrdered: exists(db.select().from(orderLine).where(eq(orderLine.variantId, variant.id)))
        .mapWith(Boolean)
        .as("is_ordered"),
      values: sql<string[]>`array(${db
        .select({ id: variantValue.valueId })
        .from(variantValue)
        .where(eq(variantValue.variantId, variant.id))})`.as("values"),
    })
    .from(variant)
    .where(eq(variant.productId, productId));
  const places = new Map(combine(options).map((ids, place) => [combinationKey(ids), place]));
  const placeOf = ({ valueIds }: { valueIds: string[] }) => places.get(combinationKey(valueIds))!;
  return rows
    .map(({ values, ...row }) => {
      const valueIds = options.map(
        (option) => option.values.find(({ id }) => values.includes(id))!.id,
      );
      return { ...row, valueIds, name: nameCombination(options, valueIds) };
    })
    .toSorted((a, b) => placeOf(a) - placeOf(b));
}

export type Variant = Awaited<ReturnType<typeof readVariants>>[number];

/** Reads in several steps, so nobody may change the Product in between. */
export async function readProduct(db: Transaction, id: string) {
  const [found] = await db
    .select({
      id: product.id,
      name: product.name,
      description: product.description,
      categoryId: product.categoryId,
      category: category.name,
      status: product.status,
    })
    .from(product)
    .innerJoin(category, eq(category.id, product.categoryId))
    .where(eq(product.id, id));
  if (!found) return null;
  const options = await readOptions(db, id);
  const variants = await readVariants(db, id, options);
  return {
    ...found,
    /** Without any, its one Variant is not worth mentioning. */
    options,
    variants,
    /** Whether any of its Variants ever was, in which case it cannot be deleted. */
    isOrdered: variants.some(({ isOrdered }) => isOrdered),
  };
}

export type Product = NonNullable<Awaited<ReturnType<typeof readProduct>>>;

/** Reads a Product that is about to change. Until then, nobody else can change or order it. */
export async function lockProduct(tx: Transaction, id: string) {
  await tx.select({ id: product.id }).from(product).where(eq(product.id, id)).for("update");
  await tx.select({ id: variant.id }).from(variant).where(eq(variant.productId, id)).for("update");
  // Only now, because the locks wait for anyone who is just doing so.
  const found = await readProduct(tx, id);
  if (!found) throw new RefusedError("This Product no longer exists.");
  return found;
}

/** Makes a change to the Products, and records everything that the work says it did. */
export async function changeProducts(
  { db, clock }: Dependencies,
  actor: StaffMember,
  work: (tx: Transaction) => Promise<Activity[]>,
  { skuTaken = "Another Product already has this SKU." } = {},
) {
  requirePermission(actor, "products:manage");
  try {
    await db.transaction(async (tx) => {
      for (const what of await work(tx)) await recordActivity({ db: tx, clock }, actor, what);
    });
  } catch (error) {
    throw explainConstraint(error, {
      variant_sku_unique: skuTaken,
      product_category_id_category_id_fk: "This Category no longer exists. Choose another.",
    });
  }
}

type Sellable = Pick<Variant, "sku" | "price" | "compareAtPrice">;

/** The name says whose prices they are, if that could be unclear. */
export function requireHigherCompareAtPrice(
  { price, compareAtPrice }: Omit<Sellable, "sku">,
  name?: string,
) {
  if (compareAtPrice !== null && compareAtPrice <= price) {
    const whose = name ? ` of ${name}` : "";
    throw new RefusedError(`The "compare at" price${whose} must be higher than the price.`);
  }
}

/** For the Activity Log. A Product without Options is said to have changed itself. */
export function describeVariantChanges(
  { kind, name }: { kind: "product-changed" | "variant-changed"; name: string },
  before: Sellable,
  after: Sellable,
  currency: Currency,
): Activity[] {
  const write = (price: number | null) => (price === null ? null : formatMoney(price, currency));
  const changes = [
    { detail: "sku", from: before.sku, to: after.sku },
    { detail: "price", from: write(before.price), to: write(after.price) },
    {
      detail: "compareAtPrice",
      from: write(before.compareAtPrice),
      to: write(after.compareAtPrice),
    },
  ] as const;
  return changes
    .filter(({ detail }) => after[detail] !== before[detail])
    .map((change) => ({ kind, name, ...change }));
}
