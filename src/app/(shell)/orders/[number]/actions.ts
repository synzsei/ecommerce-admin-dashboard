"use server";

import { makeChange } from "@/app/make-change";
import {
  changeOrder,
  changeShipment,
  deliverOrder,
  markOrderPaid,
  shipOrder,
  type OrderChangeInput,
  type ShipmentInput,
} from "@/operations/order-changes";
import { getDependencies } from "@/server/dependencies";

export async function recordPayment(number: number) {
  return makeChange((actor) => markOrderPaid(getDependencies(), actor, number));
}

export async function ship(number: number, shipment: ShipmentInput) {
  return makeChange((actor) => shipOrder(getDependencies(), actor, number, shipment));
}

export async function deliver(number: number) {
  return makeChange((actor) => deliverOrder(getDependencies(), actor, number));
}

/** What was typed stays after a refusal, also if it can no longer be saved. */
const keepsForm = { refreshesAfterRefusal: false };

export async function saveShipment(number: number, changes: Partial<ShipmentInput>) {
  return makeChange(
    (actor) => changeShipment(getDependencies(), actor, number, changes),
    keepsForm,
  );
}

export async function saveOrder(number: number, changes: OrderChangeInput) {
  return makeChange((actor) => changeOrder(getDependencies(), actor, number, changes), keepsForm);
}
