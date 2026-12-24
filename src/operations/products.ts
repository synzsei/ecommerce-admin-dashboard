import { randomUUID } from "node:crypto";
import { and, asc, eq, exists, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { productDetails, recordActivity, type Activity, type ProductDetail } from "./activity";
import { explainConstraint } from "./broken-constraint";
import type { Dependencies } from "./dependencies";
import { readStore } from "./get-store";
import { contains, findPage, inDirection, listViewShape, ROWS_PER_PAGE } from "./list-view";
import { amountInput, formatMoney, type Currency } from "./money";
import { requirePermission } from "./permissions";
import { productStatuses, type ProductStatus } from "./product-status";
import { RefusedError } from "./refused-error";
import type { StaffMember } from "./staff-member";
import { linesOfText, optional, tidyText } from "./text-input";
import type { Database, Transaction } from "@/server/db/database";
import { category, orderLine, product, variant } from "@/server/db/schema";

/** As typed into a form. */
const productInput = z.object({
  name: tidyText.pipe(
    z.string().min(1, "Enter a name.").max(120, "Use at most 120 characters for the name."),
  ),
  description: linesOfText.pipe(
    z.string().max(5000, "Use at most 5000 characters for the description."),
  ),
  categoryId: z.string().min(1, "Choose a Category."),
  sku: tidyText.pipe(
    z.string().min(1, "Enter a SKU.").max(60, "Use at most 60 characters for the SKU."),
  ),
  price: amountInput("a price"),
  compareAtPrice: optional(amountInput('a "compare at" price')),
});

export type ProductInput = z.input<typeof productInput>;

const productChanges = productInput.partial();

export const productViewInput = z.object({
  ...listViewShape,
  sort: z.enum(["name", "sku", "price"]).default("name"),
  /** The id of the Category they are in. */
  category: z.uuid().optional(),
  status: z.enum(productStatuses).optional(),
});

/** The Products, each with its SKU and price. */
export async function listProducts(
  { db }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof productViewInput> = {},
) {
  requirePermission(actor, "products:view");
  const view = productViewInput.parse(input);
  const { search, sort, direction } = view;
  const found = db
    .select({
      id: product.id,
      name: product.name,
      sku: variant.sku,
      category: sql<string>`${category.name}`.as("category"),
      price: variant.price,
      status: product.status,
    })
    .from(product)
    .innerJoin(variant, eq(variant.productId, product.id))
    .innerJoin(category, eq(category.id, product.categoryId))
    .where(
      and(
        search ? or(contains(product.name, search), contains(variant.sku, search)) : undefined,
        view.category ? eq(product.categoryId, view.category) : undefined,
        view.status ? eq(product.status, view.status) : undefined,
      ),
    )
    .as("found");

  const { offset, ...pages } = await findPage(db, found, view.page);
  const byName = sql`lower(${found.name})`;
  const columns = { name: byName, sku: sql`lower(${found.sku})`, price: found.price };
  const rows = await db
    .select()
    .from(found)
    // Several may have the same name, but each needs its own place among the pages.
    .orderBy(inDirection(columns[sort], direction), byName, found.id)
    .limit(ROWS_PER_PAGE)
    .offset(offset);
  return { rows, ...pages };
}

export type ListedProduct = Awaited<ReturnType<typeof listProducts>>["rows"][number];

async function readProduct(db: Database | Transaction, id: string) {
  const [found] = await db
    .select({
      id: product.id,
      name: product.name,
      description: product.description,
      categoryId: product.categoryId,
      category: category.name,
      status: product.status,
      sku: variant.sku,
      price: variant.price,
      compareAtPrice: variant.compareAtPrice,
      /** Whether it ever was, in which case it cannot be deleted. */
      isOrdered: exists(db.select().from(orderLine).where(eq(orderLine.variantId, variant.id)))
        .mapWith(Boolean)
        .as("is_ordered"),
    })
    .from(product)
    .innerJoin(variant, eq(variant.productId, product.id))
    .innerJoin(category, eq(category.id, product.categoryId))
    .where(eq(product.id, id));
  return found ?? null;
}

export type Product = NonNullable<Awaited<ReturnType<typeof readProduct>>>;

/** Everything about a Product, or nothing if there is no such Product. */
export async function getProduct({ db }: Dependencies, actor: StaffMember, id: string) {
  requirePermission(actor, "products:view");
  return readProduct(db, id);
}

type Prices = { price: number; compareAtPrice: number | null };

function requireHigherCompareAtPrice({ price, compareAtPrice }: Prices) {
  if (compareAtPrice !== null && compareAtPrice <= price) {
    throw new RefusedError('The "compare at" price must be higher than the price.');
  }
}

/** Makes a change to the Products, and records everything that the work says it did. */
async function changeProducts(
  { db, clock }: Dependencies,
  actor: StaffMember,
  work: (tx: Transaction) => Promise<Activity[]>,
) {
  requirePermission(actor, "products:manage");
  try {
    await db.transaction(async (tx) => {
      for (const what of await work(tx)) await recordActivity({ db: tx, clock }, actor, what);
    });
  } catch (error) {
    throw explainConstraint(error, {
      variant_sku_unique: "Another Product already has this SKU.",
      product_category_id_category_id_fk: "This Category no longer exists. Choose another.",
    });
  }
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

/** Reads a Product that is about to change. Until then, nobody else can change or order it. */
async function lockProduct(tx: Transaction, id: string) {
  await tx.select({ id: product.id }).from(product).where(eq(product.id, id)).for("update");
  await tx.select({ id: variant.id }).from(variant).where(eq(variant.productId, id)).for("update");
  // Only now, because the locks wait for anyone who is just doing so.
  const found = await readProduct(tx, id);
  if (!found) throw new RefusedError("This Product no longer exists.");
  return found;
}

/** For the Activity Log. */
function describe(saved: Product, currency: Currency): Record<ProductDetail, string | null> {
  const { category, sku, price, compareAtPrice } = saved;
  return {
    categoryId: category,
    sku,
    price: formatMoney(price, currency),
    compareAtPrice: compareAtPrice === null ? null : formatMoney(compareAtPrice, currency),
  };
}

function describeChanges(before: Product, after: Product, currency: Currency): Activity[] {
  const { name } = after;
  const what: Activity[] = [];
  if (name !== before.name) what.push({ kind: "product-renamed", from: before.name, to: name });
  if (after.description !== before.description) {
    what.push({ kind: "product-description-changed", name });
  }
  const [from, to] = [describe(before, currency), describe(after, currency)];
  for (const detail of productDetails) {
    if (after[detail] === before[detail]) continue;
    what.push({ kind: "product-changed", name, detail, from: from[detail], to: to[detail] });
  }
  return what;
}

/** Changes a Product. What is left out stays as it is. */
export async function changeProduct(
  dependencies: Dependencies,
  actor: StaffMember,
  id: string,
  input: Partial<ProductInput>,
) {
  await changeProducts(dependencies, actor, async (tx) => {
    const changes = productChanges.parse(input);
    const before = await lockProduct(tx, id);
    const { name, description, categoryId, sku, price, compareAtPrice } = { ...before, ...changes };
    requireHigherCompareAtPrice({ price, compareAtPrice });

    await tx.update(product).set({ name, description, categoryId }).where(eq(product.id, id));
    await tx.update(variant).set({ sku, price, compareAtPrice }).where(eq(variant.productId, id));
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
        : "One of these Products no longer exists, so none were archived.",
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

/** Deletes a Product for good, which only works if it was never ordered. */
export async function deleteProduct(dependencies: Dependencies, actor: StaffMember, id: string) {
  await changeProducts(dependencies, actor, async (tx) => {
    const { name, status, isOrdered } = await lockProduct(tx, id);
    if (isOrdered) {
      const advice = status === "archived" ? "It is archived already." : "Archive it instead.";
      throw new RefusedError(`${name} has been ordered, so it cannot be deleted. ${advice}`);
    }
    await tx.delete(product).where(eq(product.id, id));
    return [{ kind: "product-deleted", name }];
  });
}
