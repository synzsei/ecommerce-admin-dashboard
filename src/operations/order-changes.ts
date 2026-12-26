import { asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { recordActivity, type Activity, type OrderDetail } from "./activity";
import { addressInput } from "./customers";
import type { Dependencies } from "./dependencies";
import { fulfillmentStatusNames, paymentStatusNames } from "./order-status";
import { formatOrderNumber } from "./order-totals";
import { requirePermission } from "./permissions";
import { RefusedError } from "./refused-error";
import type { StaffMember } from "./staff-member";
import { linesOfText, optional, tidyText } from "./text-input";
import type { Transaction } from "@/server/db/database";
import { order } from "@/server/db/schema";

/*
 * What can still change about an Order once it is placed. Its Order Lines and amounts cannot.
 */

/** Reads Orders that are about to change. Until then, nobody else can change them. */
const lockOrders = (tx: Transaction, numbers: number[]) =>
  tx
    .select()
    .from(order)
    .where(inArray(order.number, numbers))
    // Always in the same order, so that no two people ever wait for each other.
    .orderBy(asc(order.number))
    .for("update");

type LockedOrder = Awaited<ReturnType<typeof lockOrders>>[number];

const nameOrder = (number: number) => `Order ${formatOrderNumber(number)}`;
const explainAbsence = (number: number) => `${nameOrder(number)} does not exist.`;

/** What to save of an Order, and what to say of it in the Activity Log. */
type OrderChange = { values: Partial<typeof order.$inferInsert>; done: Activity[] };

/** Makes the change that is worked out from how the Order stands, if there is any, and records it. */
async function changeOne(
  { db, clock }: Dependencies,
  actor: StaffMember,
  number: number,
  work: (found: LockedOrder) => OrderChange,
) {
  await db.transaction(async (tx) => {
    const [found] = await lockOrders(tx, [number]);
    if (!found) throw new RefusedError(explainAbsence(number));
    const { values, done } = work(found);
    if (done.length === 0) return;
    await tx.update(order).set(values).where(eq(order.number, number));
    for (const what of done) await recordActivity({ db: tx, clock }, actor, what);
  });
}

/** Records that the Store has the money for an Order. It does not collect any (ADR 0004). */
export async function markOrderPaid(
  dependencies: Dependencies,
  actor: StaffMember,
  number: number,
) {
  requirePermission(actor, "orders:mark-paid");
  await changeOne(dependencies, actor, number, ({ paymentStatus }) => {
    if (paymentStatus !== "unpaid") {
      throw new RefusedError(
        `${nameOrder(number)} is already ${paymentStatusNames[paymentStatus]}.`,
      );
    }
    return {
      values: { paymentStatus: "paid", paidAt: dependencies.clock.now() },
      done: [{ kind: "order-paid", number }],
    };
  });
}

/** As typed into a form. Either can be left blank, and follow later. */
const shipmentInput = z.object({
  carrier: optional(
    tidyText.pipe(z.string().max(60, "Use at most 60 characters for the carrier.")),
  ),
  trackingNumber: optional(
    tidyText.pipe(z.string().max(100, "Use at most 100 characters for the tracking number.")),
  ),
});

export type ShipmentInput = z.input<typeof shipmentInput>;

const shipmentChanges = shipmentInput.partial();

/** Why an Order cannot be shipped, if it cannot. Whether it is paid does not matter. */
function explainWhyNotShippable({ number, fulfillmentStatus }: LockedOrder) {
  if (fulfillmentStatus === "unfulfilled") return undefined;
  return `${nameOrder(number)} is already ${fulfillmentStatusNames[fulfillmentStatus]}.`;
}

/** Marks an Order shipped, as a whole. */
export async function shipOrder(
  dependencies: Dependencies,
  actor: StaffMember,
  number: number,
  input: ShipmentInput,
) {
  requirePermission(actor, "orders:fulfill");
  const shipment = shipmentInput.parse(input);
  await changeOne(dependencies, actor, number, (found) => {
    const problem = explainWhyNotShippable(found);
    if (problem) throw new RefusedError(problem);
    return {
      values: { fulfillmentStatus: "shipped", ...shipment },
      done: [{ kind: "order-shipped", number }],
    };
  });
}

const selectionInput = z.array(z.int()).min(1, "Select at least one Order.");

/**
 * Marks several Orders shipped, each without a carrier or tracking number so far. Those that cannot be
 * do not keep the others from it. Says which were, and why each of the rest was not.
 */
export async function shipOrders(
  { db, clock }: Dependencies,
  actor: StaffMember,
  selected: number[],
) {
  requirePermission(actor, "orders:fulfill");
  const numbers = [...new Set(selectionInput.parse(selected))].toSorted((a, b) => a - b);
  return db.transaction(async (tx) => {
    const found = await lockOrders(tx, numbers);
    const shipped: number[] = [];
    const refused: string[] = [];
    for (const number of numbers) {
      const one = found.find((order) => order.number === number);
      const problem = one ? explainWhyNotShippable(one) : explainAbsence(number);
      if (problem) refused.push(problem);
      else shipped.push(number);
    }
    if (shipped.length > 0) {
      const values = { fulfillmentStatus: "shipped" } as const;
      await tx.update(order).set(values).where(inArray(order.number, shipped));
    }
    for (const number of shipped) {
      await recordActivity({ db: tx, clock }, actor, { kind: "order-shipped", number });
    }
    return { shipped, refused };
  });
}

/** Marks an Order delivered, which it can only be once it is shipped. */
export async function deliverOrder(dependencies: Dependencies, actor: StaffMember, number: number) {
  requirePermission(actor, "orders:fulfill");
  await changeOne(dependencies, actor, number, ({ fulfillmentStatus }) => {
    if (fulfillmentStatus === "unfulfilled") {
      throw new RefusedError(
        `${nameOrder(number)} has not been shipped yet, so it cannot be Delivered.`,
      );
    }
    if (fulfillmentStatus === "delivered") {
      throw new RefusedError(`${nameOrder(number)} is already Delivered.`);
    }
    return {
      values: { fulfillmentStatus: "delivered" },
      done: [{ kind: "order-delivered", number }],
    };
  });
}

/** What of these details is not yet as it should be. */
function changeDetails(
  found: LockedOrder,
  changes: Partial<Record<OrderDetail, string | null>>,
): OrderChange {
  const details = Object.keys(changes) as OrderDetail[];
  const changed = details.filter(
    (detail) => changes[detail] !== undefined && changes[detail] !== found[detail],
  );
  const { number } = found;
  return {
    values: changes,
    done: changed.map((detail) => ({ kind: "order-changed", number, detail })),
  };
}

/** Changes who delivers an Order and its tracking number. What is left out stays as it is. */
export async function changeShipment(
  dependencies: Dependencies,
  actor: StaffMember,
  number: number,
  input: Partial<ShipmentInput>,
) {
  requirePermission(actor, "orders:fulfill");
  const changes = shipmentChanges.parse(input);
  await changeOne(dependencies, actor, number, (found) => {
    if (found.fulfillmentStatus === "unfulfilled") {
      throw new RefusedError(`${nameOrder(number)} has not been shipped yet.`);
    }
    return changeDetails(found, changes);
  });
}

/** As typed into a form. */
const orderChanges = z
  .object({
    address: addressInput,
    notes: optional(
      linesOfText.pipe(z.string().max(5000, "Use at most 5000 characters for the notes.")),
    ),
  })
  .partial();

export type OrderChangeInput = z.input<typeof orderChanges>;

/**
 * Corrects where an Order goes, which only works until it is shipped, and changes its internal
 * notes. What is left out stays as it is.
 */
export async function changeOrder(
  dependencies: Dependencies,
  actor: StaffMember,
  number: number,
  input: OrderChangeInput,
) {
  requirePermission(actor, "orders:edit");
  const changes = orderChanges.parse(input);
  await changeOne(dependencies, actor, number, (found) => {
    const { fulfillmentStatus } = found;
    const isRedirected = changes.address !== undefined && changes.address !== found.address;
    if (isRedirected && fulfillmentStatus !== "unfulfilled") {
      const status = fulfillmentStatusNames[fulfillmentStatus];
      throw new RefusedError(
        `The shipping address can no longer change, because ${nameOrder(number)} is already ${status}.`,
      );
    }
    return changeDetails(found, changes);
  });
}
