import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { recordActivity } from "./activity";
import { addressInput } from "./customers";
import type { Dependencies } from "./dependencies";
import { readStore } from "./get-store";
import { findStock, lockToOrder } from "./inventory";
import { contains, findPage, inDirection, listViewShape, ROWS_PER_PAGE } from "./list-view";
import { amountInput, currencies, formatMoney, MAX_CENTS } from "./money";
import { fulfillmentStatuses, paymentStatuses } from "./order-status";
import { addUpGoods, addUpOrder, formatOrderNumber } from "./order-totals";
import { requirePermission } from "./permissions";
import { formatCount, quantityInput } from "./quantity";
import { RefusedError } from "./refused-error";
import type { StaffMember } from "./staff-member";
import { dayInput, isWithinDays } from "./store-days";
import type { Database, Transaction } from "@/server/db/database";
import {
  customer,
  order,
  orderLine,
  staffMember,
  stockMovement,
  store,
  variant,
} from "@/server/db/schema";

const orderInput = z.object({
  /**
   * The same each time that one draft is placed, which is tried again when the answer to an earlier
   * attempt got lost. If that did place the Order, there is no second one.
   */
  draftId: z.uuid().optional(),
  customerId: z.string().min(1, "Choose a Customer."),
  lines: z
    .array(z.object({ variantId: z.string(), quantity: quantityInput }))
    .min(1, "Add at least one Variant."),
  /** Where it goes. Left out, that is the Customer's own address. */
  address: addressInput.optional(),
  /** Left out, it is the Store's. */
  shippingFee: amountInput("a shipping fee").optional(),
  /** What the Customer was told that it comes to, with the total in cents. Refused if that has changed since. */
  quoted: z.object({ total: z.int(), currency: z.enum(currencies) }).optional(),
});

/** What is ordered, with numbers as typed into a form. */
export type OrderInput = z.input<typeof orderInput>;

/** What Orders are placed with, unless one gets something else. */
const selectTerms = (db: Database | Transaction) =>
  db
    .select({
      currency: store.currency,
      taxRate: store.taxRate,
      shippingFee: store.shippingFee,
    })
    .from(store);

/** What an Order would be placed with now, for working out beforehand what it comes to. */
export async function getOrderTerms({ db }: Dependencies, actor: StaffMember) {
  requirePermission(actor, "orders:create");
  const [terms] = await selectTerms(db);
  return terms!;
}

/** Every Variant that can be ordered, whether or not there is any in stock. */
function findSellable(db: Database) {
  const all = findStock(db);
  return db.select().from(all).where(eq(all.isSellable, true)).as("sellable");
}

type FoundSellable = ReturnType<typeof findSellable>;

const sellableColumns = ({ id, name, sku, price, stock, image }: FoundSellable) => ({
  id,
  name,
  sku,
  price,
  stock,
  image,
});

/** How many Variants are found at a time. With more, whoever searches has to say more. */
const SELLABLE_AT_A_TIME = 10;

/** The first Variants that can be ordered and have the text in their name or SKU, and how many do. */
export async function listSellable({ db }: Dependencies, actor: StaffMember, search?: string) {
  requirePermission(actor, "orders:create");
  const sought = listViewShape.search.parse(search);
  const all = findSellable(db);
  const isFound = sought ? or(contains(all.name, sought), contains(all.sku, sought)) : undefined;
  const rows = await db
    .select(sellableColumns(all))
    .from(all)
    .where(isFound)
    .orderBy(sql`lower(${all.productName})`, all.productId, all.places)
    .limit(SELLABLE_AT_A_TIME);
  return { rows, total: await db.$count(all, isFound) };
}

/** Those of these Variants that can be ordered, as they are now, in no particular order. */
export async function getSellable({ db }: Dependencies, actor: StaffMember, ids: string[]) {
  requirePermission(actor, "orders:create");
  const all = findSellable(db);
  return db.select(sellableColumns(all)).from(all).where(inArray(all.id, ids));
}

export type SellableVariant = Awaited<ReturnType<typeof getSellable>>[number];

type WantedLine = z.output<typeof orderInput>["lines"][number];

/** The Order Lines, as they are kept. Refused if one of the Variants cannot be sold like this. */
async function readLines(tx: Transaction, wanted: WantedLine[]) {
  const ids = wanted.map(({ variantId }) => variantId);
  const found = await lockToOrder(tx, ids);
  const lines = wanted.map(({ variantId, quantity }) => {
    const variant = found.find(({ id }) => id === variantId);
    if (!variant) throw new RefusedError("One of the Variants no longer exists.");
    return { variant, quantity };
  });

  const twice = lines.find(({ variant }, index) => ids.indexOf(variant.id) < index);
  if (twice) throw new RefusedError(`${twice.variant.name} is in the Order twice.`);
  const unsold = lines.filter(({ variant }) => !variant.isSellable);
  const short = lines.filter(({ variant, quantity }) => quantity > variant.stock);
  const problems =
    unsold.length > 0
      ? unsold.map(({ variant }) => `${variant.name} is not on sale.`)
      : short.map(({ variant }) => explainShortage(variant));
  if (problems.length > 0) throw new RefusedError(problems.join(" "));

  return lines.map(({ variant: { id: variantId, name, sku, price }, quantity }) => ({
    variantId,
    name,
    sku,
    price,
    quantity,
  }));
}

function explainShortage({ name, stock }: { name: string; stock: number }) {
  if (stock === 0) return `${name} is out of stock.`;
  return `There ${stock === 1 ? "is" : "are"} only ${formatCount(stock)} of ${name} in stock.`;
}

/** Refused because the draft was placed before it was changed. Says as what, so a page can lead there. */
export class AlreadyPlacedError extends RefusedError {
  constructor(readonly number: number) {
    const placed = formatOrderNumber(number);
    super(`This was already placed as Order ${placed}, without your latest changes.`);
    this.name = "AlreadyPlacedError";
  }
}

/** The number of the Order that this draft was already placed as, if it was. */
async function findPlaced(tx: Transaction, draftId: string, wanted: z.output<typeof orderInput>) {
  // Another attempt may be placing it right now, so this waits until that is done.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${draftId}, 0))`);
  const [placed] = await tx.select().from(order).where(eq(order.draftId, draftId));
  if (!placed) return undefined;
  const { number, customerId, address, shippingFee } = placed;
  const lines = await tx
    .select({ variantId: orderLine.variantId, quantity: orderLine.quantity })
    .from(orderLine)
    .where(eq(orderLine.orderNumber, number));
  const isSame =
    wanted.customerId === customerId &&
    (wanted.address === undefined || wanted.address === address) &&
    (wanted.shippingFee === undefined || wanted.shippingFee === shippingFee) &&
    wanted.lines.length === lines.length &&
    lines.every((line) =>
      wanted.lines.some(
        ({ variantId, quantity }) => variantId === line.variantId && quantity === line.quantity,
      ),
    );
  if (!isSame) throw new AlreadyPlacedError(number);
  return number;
}

/**
 * Places an Order, and takes what it has out of stock. Returns its number. Every Order is created
 * here, wherever it comes from (ADR 0004).
 */
export async function createOrder(
  { db, clock }: Dependencies,
  actor: StaffMember,
  input: OrderInput,
) {
  requirePermission(actor, "orders:create");
  const parsed = orderInput.parse(input);
  const { draftId, customerId, lines: wanted, quoted, ...chosen } = parsed;
  return db.transaction(async (tx) => {
    // Before anything is checked, because the Order itself may be why there is no more in stock.
    const earlier = draftId && (await findPlaced(tx, draftId, parsed));
    if (earlier) return earlier;

    // Locked, so that the currency cannot change until there is an Order to keep it from that.
    const [terms] = await selectTerms(tx).for("share");
    const [orderedBy] = await tx
      .select({ address: customer.address })
      .from(customer)
      .where(eq(customer.id, customerId))
      .for("share");
    if (!orderedBy) throw new RefusedError("This Customer no longer exists.");
    const lines = await readLines(tx, wanted);

    const { taxRate, currency } = terms!;
    const shippingFee = chosen.shippingFee ?? terms!.shippingFee;
    // Blank is an address too: whoever placed it says that it goes nowhere.
    const address = chosen.address === undefined ? orderedBy.address : chosen.address;
    const { goods, tax, total } = addUpOrder({ lines, taxRate, shippingFee });
    if (goods > MAX_CENTS) {
      throw new RefusedError(
        `The goods in an Order can be worth at most ${formatMoney(MAX_CENTS, currency)}.`,
      );
    }
    if (quoted && !(quoted.total === total && quoted.currency === currency)) {
      const now = formatMoney(total, currency);
      const before = formatMoney(quoted.total, quoted.currency);
      throw new RefusedError(
        `The total is now ${now} instead of ${before}, because a price, the tax rate or the currency has changed. Check it, then place the Order again.`,
      );
    }
    const by = { staffMemberId: actor.id };
    const at = clock.now();
    // As late as possible, because a number stays unused if the Order is refused after this.
    const [placed] = await tx
      .insert(order)
      .values({ customerId, placedAt: at, ...by, address, taxRate, tax, shippingFee, draftId })
      .returning({ number: order.number });
    const { number } = placed!;
    await tx.insert(orderLine).values(
      lines.map((line, position) => ({
        id: randomUUID(),
        orderNumber: number,
        position,
        ...line,
      })),
    );
    await tx.insert(stockMovement).values(
      lines.map(({ variantId, quantity }) => ({
        variantId,
        quantity: -quantity,
        reason: "order" as const,
        at,
        ...by,
        orderNumber: number,
      })),
    );
    const what = { kind: "order-created", number, customerId } as const;
    await recordActivity({ db: tx, clock }, actor, what);
    return number;
  });
}

/** Everything about an Order, or nothing if there is none with this number. */
export async function getOrder({ db }: Dependencies, actor: StaffMember, number: number) {
  requirePermission(actor, "orders:view");
  const [found] = await db
    .select({
      number: order.number,
      customer: { id: customer.id, name: customer.name },
      placedAt: order.placedAt,
      placedBy: staffMember.name,
      address: order.address,
      paymentStatus: order.paymentStatus,
      paidAt: order.paidAt,
      fulfillmentStatus: order.fulfillmentStatus,
      carrier: order.carrier,
      trackingNumber: order.trackingNumber,
      notes: order.notes,
      taxRate: order.taxRate,
      tax: order.tax,
      shippingFee: order.shippingFee,
    })
    .from(order)
    .innerJoin(customer, eq(customer.id, order.customerId))
    .innerJoin(staffMember, eq(staffMember.id, order.staffMemberId))
    .where(eq(order.number, number));
  if (!found) return null;
  const lines = await db
    .select({
      id: orderLine.id,
      productId: variant.productId,
      name: orderLine.name,
      sku: orderLine.sku,
      price: orderLine.price,
      quantity: orderLine.quantity,
    })
    .from(orderLine)
    .innerJoin(variant, eq(variant.id, orderLine.variantId))
    .where(eq(orderLine.orderNumber, number))
    .orderBy(asc(orderLine.position));
  const goods = addUpGoods(lines);
  // With the tax as it was worked out then, however that may be done by now.
  return { ...found, lines, goods, total: goods + found.tax + found.shippingFee };
}

export type Order = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

/** What the Orders of one Customer can be asked for. */
export const customerOrderViewInput = z.object({
  sort: z.enum(["number", "total"]).default("number"),
  direction: listViewShape.direction.default("desc"),
  page: listViewShape.page,
  payment: z.enum(paymentStatuses).optional(),
  fulfillment: z.enum(fulfillmentStatuses).optional(),
  /** The first and last day they were placed, in the Store's time zone. */
  from: dayInput.optional(),
  to: dayInput.optional(),
});

export const orderViewInput = z.object({
  search: listViewShape.search,
  ...customerOrderViewInput.shape,
  sort: z.enum(["number", "customer", "total"]).default("number"),
});

/** One page of the Orders that are what the view asks for, and of this Customer if there is one. */
async function findOrders(
  db: Database,
  { search, payment, fulfillment, from, to, ...view }: z.output<typeof orderViewInput>,
  customerId?: string,
) {
  const { timeZone } = await readStore(db);
  const goods = db
    .select({ sum: sql`sum(${orderLine.price} * ${orderLine.quantity})` })
    .from(orderLine)
    .where(eq(orderLine.orderNumber, order.number));
  const found = db
    .select({
      id: sql<string>`${order.number}::text`.as("id"),
      number: order.number,
      customerId: order.customerId,
      customer: sql<string>`${customer.name}`.as("customer"),
      placedAt: order.placedAt,
      paymentStatus: order.paymentStatus,
      fulfillmentStatus: order.fulfillmentStatus,
      total: sql`(${goods}) + ${order.tax} + ${order.shippingFee}`.mapWith(Number).as("total"),
    })
    .from(order)
    .innerJoin(customer, eq(customer.id, order.customerId))
    .where(
      and(
        customerId === undefined ? undefined : eq(order.customerId, customerId),
        search
          ? or(
              // As it is shown, so with or without the sign in front.
              contains(sql`'#' || ${order.number}`, search),
              contains(customer.name, search),
              contains(customer.email, search),
            )
          : undefined,
        payment ? eq(order.paymentStatus, payment) : undefined,
        fulfillment ? eq(order.fulfillmentStatus, fulfillment) : undefined,
        isWithinDays(order.placedAt, timeZone, { from, to }),
      ),
    )
    .as("found");

  const { offset, ...pages } = await findPage(db, found, view.page);
  const columns = {
    number: found.number,
    customer: sql`lower(${found.customer})`,
    total: found.total,
  };
  const rows = await db
    .select()
    .from(found)
    // Those that are equal come with the latest first.
    .orderBy(inDirection(columns[view.sort], view.direction), desc(found.number))
    .limit(ROWS_PER_PAGE)
    .offset(offset);
  return { rows, ...pages };
}

/** The Orders, each with its Customer and total. */
export async function listOrders(
  { db }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof orderViewInput> = {},
) {
  requirePermission(actor, "orders:view");
  return findOrders(db, orderViewInput.parse(input));
}

/** The Orders of one Customer. */
export async function listCustomerOrders(
  { db }: Dependencies,
  actor: StaffMember,
  customerId: string,
  input: z.input<typeof customerOrderViewInput> = {},
) {
  requirePermission(actor, "orders:view");
  return findOrders(db, customerOrderViewInput.parse(input), customerId);
}

export type ListedOrder = Awaited<ReturnType<typeof listOrders>>["rows"][number];
