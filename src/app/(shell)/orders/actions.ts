"use server";

import { attempt } from "@/app/attempt";
import { makeChange } from "@/app/make-change";
import type { Outcome } from "@/app/outcome";
import {
  createCustomer,
  EmailTakenError,
  type Customer,
  type CustomerInput,
} from "@/operations/customers";
import { shipOrders } from "@/operations/order-changes";
import { formatOrderNumber } from "@/operations/order-totals";
import {
  AlreadyPlacedError,
  createOrder,
  getSellable,
  type OrderInput,
  type SellableVariant,
} from "@/operations/orders";
import { RefusedError } from "@/operations/refused-error";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";

export type PlaceOutcome = Outcome & {
  number?: number;
  /** After a refusal, those of the Variants that can still be ordered, as they are now. */
  sellable?: SellableVariant[];
};

export async function place(input: OrderInput): Promise<PlaceOutcome> {
  const done: Pick<PlaceOutcome, "number" | "sellable" | "link"> = {};
  // The page is refreshed after a refusal too, because the Store Settings may have changed.
  const outcome = await makeChange(async (actor) => {
    const dependencies = getDependencies();
    try {
      done.number = await createOrder(dependencies, actor, input);
    } catch (error) {
      if (error instanceof AlreadyPlacedError) {
        const { number } = error;
        done.link = { href: `/orders/${number}`, label: `Open Order ${formatOrderNumber(number)}` };
      }
      if (error instanceof RefusedError) {
        const ids = input.lines.map(({ variantId }) => variantId);
        done.sellable = await getSellable(dependencies, actor, ids);
      }
      throw error;
    }
  });
  return { ...outcome, ...done };
}

export type AddCustomerOutcome = Outcome & {
  id?: string;
  /** Who has the email address already, if that is why it was refused. */
  holder?: Pick<Customer, "id" | "name">;
};

/** Creates a Customer for an Order that is being put together. The page then opens with them. */
export async function addCustomer(input: CustomerInput): Promise<AddCustomerOutcome> {
  const actor = await requireActingStaffMember();
  const done: Pick<AddCustomerOutcome, "id" | "holder"> = {};
  const outcome = await attempt(async () => {
    try {
      done.id = await createCustomer(getDependencies(), actor, input);
    } catch (error) {
      if (error instanceof EmailTakenError) done.holder = error.customer;
      throw error;
    }
  });
  return { ...outcome, ...done };
}

/** Which Orders were shipped, and why each of the others was not. */
export type ShipOutcome = Outcome & Partial<Awaited<ReturnType<typeof shipOrders>>>;

export async function shipSelected(numbers: number[]): Promise<ShipOutcome> {
  let result: ShipOutcome = {};
  const outcome = await makeChange(async (actor) => {
    result = await shipOrders(getDependencies(), actor, numbers);
  });
  return { ...outcome, ...result };
}
