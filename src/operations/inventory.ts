import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { recordActivity } from "./activity";
import { decimalInput } from "./decimal-input";
import type { Dependencies } from "./dependencies";
import { contains, findPage, inDirection, listViewShape, ROWS_PER_PAGE } from "./list-view";
import { movementReasons } from "./movement-reasons";
import { requirePermission } from "./permissions";
import { productStatuses } from "./product-status";
import { formatCount, MAX_QUANTITY, quantityInput } from "./quantity";
import { RefusedError } from "./refused-error";
import type { StaffMember } from "./staff-member";
import { thresholdInput } from "./store-settings";
import { optional } from "./text-input";
import type { Database, Transaction } from "@/server/db/database";
import {
  optionValue,
  product,
  productImage,
  productOption,
  staffMember,
  stockMovement,
  store,
  variant,
  variantValue,
} from "@/server/db/schema";

/**
 * Every Variant with its stock, for a query to choose from. Searching and sorting need its name, place
 * and image here, so these follow the same rules as those that readProduct gives.
 */
export function findStock(db: Database | Transaction) {
  const combination = db
    .select({
      name: sql<
        string | null
      >`string_agg(${optionValue.name}, ', ' order by ${productOption.position})`.as(
        "combination_name",
      ),
      places: sql<
        number[]
      >`array_agg(${optionValue.position} order by ${productOption.position})`.as("places"),
    })
    .from(variantValue)
    .innerJoin(optionValue, eq(optionValue.id, variantValue.valueId))
    .innerJoin(productOption, eq(productOption.id, variantValue.optionId))
    .where(eq(variantValue.variantId, variant.id))
    .as("combination");
  const moved = db
    .select({
      stock: sql`coalesce(sum(${stockMovement.quantity}), 0)`.mapWith(Number).as("stock"),
    })
    .from(stockMovement)
    .where(eq(stockMovement.variantId, variant.id))
    .as("moved");
  const image = db
    .select({ url: productImage.url })
    .from(productImage)
    .where(eq(productImage.productId, product.id))
    // Its own, or else the Product's main one.
    .orderBy(
      sql`${productImage.id} is distinct from ${variant.imageId}`,
      asc(productImage.position),
    )
    .limit(1);
  return db
    .select({
      id: variant.id,
      productId: variant.productId,
      productName: sql<string>`${product.name}`.as("product_name"),
      /** Such as "T-shirt, M, Blue", or only the Product's if that has no Options. */
      name: sql<string>`concat_ws(', ', ${product.name}, ${combination.name})`.as("name"),
      /** Where its values are among those of each Option. */
      places: combination.places,
      sku: variant.sku,
      price: variant.price,
      /** Whether it can be ordered, if there is any in stock. */
      isSellable: sql<boolean>`${variant.isOnSale} and ${product.status} = 'active'`.as(
        "is_sellable",
      ),
      status: product.status,
      image: sql<string | null>`(${image})`.as("image"),
      stock: moved.stock,
      /** Of its own, if it has one. */
      lowStockThreshold: variant.lowStockThreshold,
      /** For Variants without one of their own. */
      storeThreshold: sql`${store.lowStockThreshold}`
        .mapWith(store.lowStockThreshold)
        .as("store_threshold"),
      isLow:
        sql<boolean>`${moved.stock} <= coalesce(${variant.lowStockThreshold}, ${store.lowStockThreshold})`.as(
          "is_low",
        ),
    })
    .from(variant)
    .innerJoin(product, eq(product.id, variant.productId))
    .innerJoin(store, sql`true`)
    .innerJoinLateral(moved, sql`true`)
    .leftJoinLateral(combination, sql`true`)
    .as("found");
}

/** Everything about some Variants and their stock, in no particular order. */
export async function readStock(db: Database | Transaction, ids: string[]) {
  const found = findStock(db);
  return db.select().from(found).where(inArray(found.id, ids));
}

async function readVariantStock(db: Database | Transaction, id: string) {
  const [read] = await readStock(db, [id]);
  return read ?? null;
}

export const stockViewInput = z.object({
  ...listViewShape,
  sort: z.enum(["name", "sku", "stock"]).default("name"),
  /** Whether to list only Low Stock. */
  stock: z.enum(["low"]).optional(),
  status: z.enum(productStatuses).optional(),
});

/** The stock of every Variant. */
export async function listStock(
  { db }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof stockViewInput> = {},
) {
  requirePermission(actor, "inventory:view");
  const { search, stock, status, sort, direction, page: asked } = stockViewInput.parse(input);
  const all = findStock(db);
  const found = db
    .select()
    .from(all)
    .where(
      and(
        search ? or(contains(all.name, search), contains(all.sku, search)) : undefined,
        stock === "low" ? all.isLow : undefined,
        status ? eq(all.status, status) : undefined,
      ),
    )
    .as("found");

  const { offset, ...pages } = await findPage(db, found, asked);
  const byName = sql`lower(${found.productName})`;
  const columns = { name: byName, sku: sql`lower(${found.sku})`, stock: found.stock };
  const rows = await db
    .select()
    .from(found)
    // The Variants of a Product stay in the order of its Options.
    .orderBy(inDirection(columns[sort], direction), byName, found.productId, found.places)
    .limit(ROWS_PER_PAGE)
    .offset(offset);
  return { rows, ...pages };
}

/** The stock of each Variant of a Product, in no particular order. */
export async function getProductStock({ db }: Dependencies, actor: StaffMember, productId: string) {
  requirePermission(actor, "inventory:view");
  return readProductStock(db, productId);
}

/** For operations that need it themselves. */
export async function readProductStock(db: Database | Transaction, productId: string) {
  const found = findStock(db);
  return db
    .select({ id: found.id, stock: found.stock, isLow: found.isLow })
    .from(found)
    .where(eq(found.productId, productId));
}

export type ListedStock = Awaited<ReturnType<typeof listStock>>["rows"][number];
export type VariantStock = Awaited<ReturnType<typeof getProductStock>>[number];

/** The stock of a Variant, or nothing if there is no such Variant. */
export async function getStock({ db }: Dependencies, actor: StaffMember, id: string) {
  requirePermission(actor, "inventory:view");
  return readVariantStock(db, id);
}

export const movementViewInput = z.object({
  sort: z.enum(["time"]).default("time"),
  direction: listViewShape.direction.default("desc"),
  reason: z.enum(movementReasons).optional(),
  page: listViewShape.page,
});

/** The Stock Movements of a Variant, each with the stock that it left. */
export async function listMovements(
  { db }: Dependencies,
  actor: StaffMember,
  variantId: string,
  input: z.input<typeof movementViewInput> = {},
) {
  requirePermission(actor, "inventory:view");
  const { reason, direction, page: asked } = movementViewInput.parse(input);
  const history = db
    .select({
      id: stockMovement.id,
      at: stockMovement.at,
      reason: stockMovement.reason,
      quantity: stockMovement.quantity,
      stockAfter: sql`sum(${stockMovement.quantity}) over (order by ${stockMovement.id})`
        .mapWith(Number)
        .as("stock_after"),
      /** The cause: who recorded it, and the Order that it was for, if any. */
      by: staffMember.name,
      orderNumber: stockMovement.orderNumber,
    })
    .from(stockMovement)
    .innerJoin(staffMember, eq(staffMember.id, stockMovement.staffMemberId))
    .where(eq(stockMovement.variantId, variantId))
    .as("history");
  const found = db
    .select()
    .from(history)
    .where(reason ? eq(history.reason, reason) : undefined)
    .as("found");
  const { offset, ...pages } = await findPage(db, found, asked);
  const rows = await db
    .select()
    .from(found)
    // In the order they were made, which is also that of their times.
    .orderBy(inDirection(found.id, direction))
    .limit(ROWS_PER_PAGE)
    .offset(offset);
  return { rows: rows.map(({ id, ...row }) => ({ id: String(id), ...row })), ...pages };
}

const differenceMessage = "Enter the difference as a whole number, such as 3 or -2.";
const differenceInput = z
  .string()
  .trim()
  .regex(/^[+-]?\d{1,7}$/, differenceMessage)
  .transform(Number)
  .refine((difference) => difference && Math.abs(difference) <= MAX_QUANTITY, differenceMessage);

const countedInput = decimalInput({
  decimals: 0,
  max: MAX_QUANTITY,
  message: "Enter a counted total that is a whole number from 0 to 1000000.",
});

const movementInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("restock"), quantity: quantityInput }),
  z.object({ kind: z.literal("damage"), quantity: quantityInput }),
  z.object({ kind: z.literal("correction"), quantity: differenceInput }),
  z.object({
    kind: z.literal("stocktake"),
    counted: countedInput,
    /** The stock as it was when it was counted, so that the count is not compared with another. */
    from: z.int(),
  }),
]);

/** What happened, as typed into a form. */
export type MovementInput = z.input<typeof movementInput>;

/** Reads a Variant that is about to change. Until then, nobody else can change it or its stock. */
async function lockVariant(tx: Transaction, id: string) {
  await tx.select({ id: variant.id }).from(variant).where(eq(variant.id, id)).for("update");
  // Only now, because the lock waits for anyone who is just doing so.
  const locked = await readVariantStock(tx, id);
  if (!locked) throw new RefusedError("This Variant no longer exists.");
  return locked;
}

/**
 * Reads Variants that are about to be ordered. Until then, nobody else can change them, their stock
 * or whether their Products are on sale. Those that are gone are left out.
 */
export async function lockToOrder(tx: Transaction, ids: string[]) {
  const products = tx
    .select({ id: variant.productId })
    .from(variant)
    .where(inArray(variant.id, ids));
  // Products come before their Variants, as in lockProduct, and each always in the same order, so
  // that no two people ever wait for each other.
  await tx
    .select({ id: product.id })
    .from(product)
    .where(inArray(product.id, products))
    .orderBy(asc(product.id))
    .for("share");
  await tx
    .select({ id: variant.id })
    .from(variant)
    .where(inArray(variant.id, ids))
    .orderBy(asc(variant.id))
    .for("update");
  // Only now, because the locks wait for anyone who is just doing so.
  return readStock(tx, ids);
}

/** The movement that brings the stock to what was counted. */
function correctTo(counted: number, from: number, stock: number) {
  if (stock !== from) {
    throw new RefusedError(
      `The stock has changed from ${formatCount(from)} to ${formatCount(stock)} since you opened this page. Reload it, check your count and try again.`,
    );
  }
  return { reason: "correction" as const, quantity: counted - stock };
}

function readMovement(movement: z.output<typeof movementInput>, stock: number) {
  switch (movement.kind) {
    case "restock":
    case "correction":
      return { reason: movement.kind, quantity: movement.quantity };
    case "damage":
      return { reason: movement.kind, quantity: -movement.quantity };
    case "stocktake":
      return correctTo(movement.counted, movement.from, stock);
  }
}

/**
 * Records a Stock Movement of a Variant. After a stocktake that is a correction by the difference,
 * or nothing if the count was right.
 */
export async function recordMovement(
  { db, clock }: Dependencies,
  actor: StaffMember,
  variantId: string,
  input: MovementInput,
) {
  requirePermission(actor, "inventory:manage");
  const movement = movementInput.parse(input);
  await db.transaction(async (tx) => {
    const { name, stock } = await lockVariant(tx, variantId);
    const { reason, quantity } = readMovement(movement, stock);
    if (quantity === 0) return;
    if (stock + quantity < 0) {
      throw new RefusedError(
        `${name} has a stock of ${formatCount(stock)}, and it cannot fall below zero.`,
      );
    }
    await tx
      .insert(stockMovement)
      .values({ variantId, quantity, reason, at: clock.now(), staffMemberId: actor.id });
    await recordActivity({ db: tx, clock }, actor, { kind: "stock-moved", name, reason, quantity });
  });
}

const thresholdChanges = z.object({ lowStockThreshold: optional(thresholdInput) }).partial();

export type ThresholdInput = z.input<typeof thresholdChanges>;

/** Gives a Variant a low-stock threshold of its own, or with a blank one, the Store's again. */
export async function changeThreshold(
  { db, clock }: Dependencies,
  actor: StaffMember,
  variantId: string,
  input: ThresholdInput,
) {
  requirePermission(actor, "inventory:manage");
  const { lowStockThreshold: to } = thresholdChanges.parse(input);
  await db.transaction(async (tx) => {
    const { name, productName, lowStockThreshold: from } = await lockVariant(tx, variantId);
    if (to === undefined || to === from) return;
    await tx.update(variant).set({ lowStockThreshold: to }).where(eq(variant.id, variantId));
    const write = (threshold: number | null) => (threshold === null ? null : String(threshold));
    await recordActivity({ db: tx, clock }, actor, {
      // Without Options, a Product is said to have changed itself.
      kind: name === productName ? "product-changed" : "variant-changed",
      name,
      detail: "lowStockThreshold",
      from: write(from),
      to: write(to),
    });
  });
}
