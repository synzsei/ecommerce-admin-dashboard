import { randomUUID } from "node:crypto";
import { and, asc, count, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Activity } from "./activity";
import {
  changeProducts,
  describeVariantChanges,
  lockProduct,
  readProduct,
  requireHigherCompareAtPrice,
  variantFields,
  type Product,
} from "./change-products";
import type { Dependencies } from "./dependencies";
import { readStore } from "./get-store";
import { readProductStock } from "./inventory";
import { contains, findPage, inDirection, listViewShape, ROWS_PER_PAGE } from "./list-view";
import type { Currency } from "./money";
import { requirePermission } from "./permissions";
import { explainWhyKept, productStatuses, type ProductStatus } from "./product-status";
import { RefusedError } from "./refused-error";
import type { StaffMember } from "./staff-member";
import { linesOfText, tidyText } from "./text-input";
import type { Transaction } from "@/server/db/database";
import { category, product, productImage, variant } from "@/server/db/schema";

/** As typed into a form. */
const productInput = z.object({
  name: tidyText.pipe(
    z.string().min(1, "Enter a name.").max(120, "Use at most 120 characters for the name."),
  ),
  description: linesOfText.pipe(
    z.string().max(5000, "Use at most 5000 characters for the description."),
  ),
  categoryId: z.string().min(1, "Choose a Category."),
  ...variantFields,
});

export type { Product, ProductImage, SkuAndPrices, Variant } from "./change-products";

export type ProductInput = z.input<typeof productInput>;

const productChanges = productInput.partial();

export const productViewInput = z.object({
  ...listViewShape,
  sort: z.enum(["name", "sku", "price"]).default("name"),
  /** The id of the Category they are in. */
  category: z.uuid().optional(),
  status: z.enum(productStatuses).optional(),
});

/** The Products, each with its SKU and price, or the first SKU and range of prices of its Variants. */
export async function listProducts(
  { db }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof productViewInput> = {},
) {
  requirePermission(actor, "products:view");
  const view = productViewInput.parse(input);
  const { search, sort, direction } = view;
  const bySku = sql`lower(${variant.sku})`;
  const ofVariants = db
    .select({
      productId: variant.productId,
      sku: sql<string>`(array_agg(${variant.sku} order by ${bySku}))[1]`.as("sku"),
      variantCount: count().as("variant_count"),
      lowestPrice: sql`min(${variant.price})`.mapWith(variant.price).as("lowest_price"),
      highestPrice: sql`max(${variant.price})`.mapWith(variant.price).as("highest_price"),
      isFound: (search ? sql`bool_or(${contains(variant.sku, search)})` : sql`true`).as("is_found"),
    })
    .from(variant)
    .groupBy(variant.productId)
    .as("of_variants");
  const mainImage = db
    .select({ url: productImage.url })
    .from(productImage)
    .where(eq(productImage.productId, product.id))
    .orderBy(asc(productImage.position))
    .limit(1);
  const found = db
    .select({
      id: product.id,
      name: product.name,
      /** The address of its main image, if it has any. */
      image: sql<string | null>`(${mainImage})`.as("image"),
      sku: ofVariants.sku,
      variantCount: ofVariants.variantCount,
      category: sql<string>`${category.name}`.as("category"),
      lowestPrice: ofVariants.lowestPrice,
      highestPrice: ofVariants.highestPrice,
      status: product.status,
    })
    .from(product)
    .innerJoin(ofVariants, eq(ofVariants.productId, product.id))
    .innerJoin(category, eq(category.id, product.categoryId))
    .where(
      and(
        search ? or(contains(product.name, search), ofVariants.isFound) : undefined,
        view.category ? eq(product.categoryId, view.category) : undefined,
        view.status ? eq(product.status, view.status) : undefined,
      ),
    )
    .as("found");

  const { offset, ...pages } = await findPage(db, found, view.page);
  const byName = sql`lower(${found.name})`;
  const price = direction === "asc" ? found.lowestPrice : found.highestPrice;
  const columns = { name: byName, sku: sql`lower(${found.sku})`, price };
  const rows = await db
    .select()
    .from(found)
    // Several may have the same name, but each needs its own place among the pages.
    .orderBy(inDirection(columns[sort], direction), byName, found.id)
    .limit(ROWS_PER_PAGE)
    .offset(offset);
  return { rows, ...pages };
}

/** Everything about a Product, or nothing if there is no such Product. */
export async function getProduct({ db }: Dependencies, actor: StaffMember, id: string) {
  requirePermission(actor, "products:view");
  // All of it as it was at one moment, because someone may just be changing the Options.
  return db.transaction((tx) => readProduct(tx, id), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
}

/** Adds a Product that comes in one form, as a Draft. Returns its id. */
export async function createProduct(
  dependencies: Dependencies,
  actor: StaffMember,
  input: ProductInput,
) {
  const id = randomUUID();
  await changeProducts(dependencies, actor, async (tx) => {
    const { sku, price, compareAtPrice, ...values } = productInput.parse(input);
    requireHigherCompareAtPrice({ price, compareAtPrice });
    await tx.insert(product).values({ id, ...values });
    await tx
      .insert(variant)
      .values({ id: randomUUID(), productId: id, sku, price, compareAtPrice });
    return [{ kind: "product-created", name: values.name }];
  });
  return id;
}

function describeChanges(before: Product, after: Product, currency: Currency): Activity[] {
  const { name } = after;
  const what: Activity[] = [];
  if (name !== before.name) what.push({ kind: "product-renamed", from: before.name, to: name });
  if (after.description !== before.description) {
    what.push({ kind: "product-description-changed", name });
  }
  if (after.categoryId !== before.categoryId) {
    const [from, to] = [before.category, after.category];
    what.push({ kind: "product-changed", name, detail: "categoryId", from, to });
  }
  if (after.options.length > 0) return what;
  const [from, to] = [before.variants[0]!, after.variants[0]!];
  return [
    ...what,
    ...describeVariantChanges({ kind: "product-changed", name }, from, to, currency),
  ];
}

/**
 * Changes a Product. What is left out stays as it is. The SKU and prices are only for a Product
 * without Options.
 */
export async function changeProduct(
  dependencies: Dependencies,
  actor: StaffMember,
  id: string,
  input: Partial<ProductInput>,
) {
  await changeProducts(dependencies, actor, async (tx) => {
    const changes = productChanges.parse(input);
    const before = await lockProduct(tx, id);
    const { sku, price, compareAtPrice, ...rest } = changes;
    const { name, description, categoryId } = { ...before, ...rest };
    await tx.update(product).set({ name, description, categoryId }).where(eq(product.id, id));

    if (sku !== undefined || price !== undefined || compareAtPrice !== undefined) {
      if (before.options.length > 0) {
        throw new RefusedError(
          "This Product now has Options, so each of its Variants has its own SKU and price.",
        );
      }
      requireHigherCompareAtPrice({ ...before.variants[0]!, ...changes });
      await tx.update(variant).set({ sku, price, compareAtPrice }).where(eq(variant.productId, id));
    }

    const after = (await readProduct(tx, id))!;
    const { currency } = await readStore(tx);
    return describeChanges(before, after, currency);
  });
}

/** Gives Products this Product Status. Those that already have it stay as they are. */
async function setStatus(tx: Transaction, ids: string[], to: ProductStatus): Promise<Activity[]> {
  const found = await tx
    .select({ id: product.id, name: product.name, from: product.status })
    .from(product)
    .where(inArray(product.id, ids))
    // Always locked in the same order, so that two people changing the same ones never both wait.
    .orderBy(asc(product.id))
    .for("update");
  if (found.length < new Set(ids).size) {
    throw new RefusedError(
      ids.length === 1
        ? "This Product no longer exists."
        : "One of these Products no longer exists, so nothing was changed.",
    );
  }
  const changed = found.filter(({ from }) => from !== to);
  if (changed.length === 0) return [];
  const changedIds = changed.map(({ id }) => id);
  await tx.update(product).set({ status: to }).where(inArray(product.id, changedIds));
  return changed.map(({ name, from }) => ({ kind: "product-status-changed", name, from, to }));
}

/** Puts a Product on sale, also one that was archived. */
export async function activateProduct(dependencies: Dependencies, actor: StaffMember, id: string) {
  await changeProducts(dependencies, actor, (tx) => setStatus(tx, [id], "active"));
}

/** Withdraws Products from sale: all of them, or none if one is refused. */
export async function archiveProducts(
  dependencies: Dependencies,
  actor: StaffMember,
  ids: string[],
) {
  await changeProducts(dependencies, actor, async (tx) => {
    if (ids.length === 0) throw new RefusedError("Select at least one Product.");
    return setStatus(tx, ids, "archived");
  });
}

/** Deletes a Product for good, with its images, which only works if it was never ordered. */
export async function deleteProduct(dependencies: Dependencies, actor: StaffMember, id: string) {
  await changeProducts(dependencies, actor, async (tx, removeFiles) => {
    const found = await lockProduct(tx, id);
    if (found.isOrdered) throw new RefusedError(explainWhyKept(found));
    const variants = await readProductStock(tx, id);
    const stock = variants.reduce((sum, variant) => sum + variant.stock, 0);
    await tx.delete(product).where(eq(product.id, id));
    removeFiles(found.images.map(({ url }) => url));
    return [{ kind: "product-deleted", name: found.name, stock }];
  });
}
