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
  productImage,
  productOption,
  variant,
  variantValue,
} from "@/server/db/schema";

/*
 * What the operations on Products and on their Variants share.
 */

export const MAX_SKU_LENGTH = 60;

/** What every Variant has of its own, as typed into a form. */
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

export type SkuAndPrices = z.input<z.ZodObject<typeof variantFields>>;

/** The images of a Product in order, so the main one first. */
const readImages = (db: Transaction, productId: string) =>
  db
    .select({
      id: productImage.id,
      url: productImage.url,
      description: productImage.description,
    })
    .from(productImage)
    .where(eq(productImage.productId, productId))
    .orderBy(asc(productImage.position));

export type ProductImage = Awaited<ReturnType<typeof readImages>>[number];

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
async function readVariants(
  db: Transaction,
  productId: string,
  options: Option[],
  images: ProductImage[],
) {
  const rows = await db
    .select({
      id: variant.id,
      sku: variant.sku,
      price: variant.price,
      compareAtPrice: variant.compareAtPrice,
      isOnSale: variant.isOnSale,
      /** The image of its own, if it has one. */
      imageId: variant.imageId,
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
      return {
        ...row,
        /** What to show for it: its own image, or else the Product's main one. */
        image: images.find(({ id }) => id === row.imageId) ?? images[0] ?? null,
        valueIds,
        name: nameCombination(options, valueIds),
      };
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
  const images = await readImages(db, id);
  const options = await readOptions(db, id);
  const variants = await readVariants(db, id, options, images);
  return {
    ...found,
    /** The first is the main one. */
    images,
    /** Without any, its one Variant is not worth mentioning. */
    options,
    variants,
    /** Whether any of its Variants ever was, in which case it cannot be deleted. */
    isOrdered: variants.some(({ isOrdered }) => isOrdered),
  };
}

export type Product = NonNullable<Awaited<ReturnType<typeof readProduct>>>;

/** The image of a Product with this id. */
export function findImage({ images }: Pick<Product, "images">, id: string) {
  const found = images.find((image) => image.id === id);
  if (!found) throw new RefusedError("This image no longer exists.");
  return found;
}

/** Reads a Product that is about to change. Until then, nobody else can change or order it. */
export async function lockProduct(tx: Transaction, id: string) {
  await tx.select({ id: product.id }).from(product).where(eq(product.id, id)).for("update");
  await tx.select({ id: variant.id }).from(variant).where(eq(variant.productId, id)).for("update");
  // Only now, because the locks wait for anyone who is just doing so.
  const found = await readProduct(tx, id);
  if (!found) throw new RefusedError("This Product no longer exists.");
  return found;
}

/**
 * Makes a change to the Products, and records everything that the work says it did. The files of
 * images that are gone after it are for the work to pass to `removeFiles`.
 */
export async function changeProducts(
  { db, clock, images }: Dependencies,
  actor: StaffMember,
  work: (tx: Transaction, removeFiles: (urls: string[]) => void) => Promise<Activity[]>,
  { skuTaken = "Another Product already has this SKU." } = {},
) {
  requirePermission(actor, "products:manage");
  try {
    await db.transaction(async (tx) => {
      const files: string[] = [];
      const done = await work(tx, (urls) => files.push(...urls));
      for (const what of done) await recordActivity({ db: tx, clock }, actor, what);
      // Last, for the reasons that replaceImage has, and because recording may refuse the change.
      if (files.length > 0) await images.remove(files);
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
