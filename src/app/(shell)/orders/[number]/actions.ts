"use server";

import { makeChange } from "@/app/make-change";
import {
  changeNotes,
  changeTracking,
  correctAddress,
  deliverOrder,
  markOrderPaid,
  shipOrder,
  type TrackingInput,
} from "@/operations/order-changes";
import { getDependencies } from "@/server/dependencies";

export async function recordPayment(number: number) {
  return makeChange((actor) => markOrderPaid(getDependencies(), actor, number));
}

export async function deliver(number: number) {
  return makeChange((actor) => deliverOrder(getDependencies(), actor, number));
}

/** What was typed stays after a refusal, also if it can no longer be saved. */
const keepsForm = { refreshesAfterRefusal: false };

export async function ship(number: number, tracking: TrackingInput) {
  return makeChange((actor) => shipOrder(getDependencies(), actor, number, tracking), keepsForm);
}

export async function saveTracking(number: number, changes: Partial<TrackingInput>) {
  return makeChange(
    (actor) => changeTracking(getDependencies(), actor, number, changes),
    keepsForm,
  );
}

/** Without an address if it was not edited, and then there is nothing to do. */
export async function saveAddress(number: number, { address }: { address?: string }) {
  return makeChange(async (actor) => {
    if (address !== undefined) await correctAddress(getDependencies(), actor, number, address);
  }, keepsForm);
}

/** Takes the notes that the form started with too. Without others, there is nothing to do. */
export async function saveNotes(number: number, from: string, { notes }: { notes?: string }) {
  return makeChange(async (actor) => {
    if (notes === undefined) return;
    await changeNotes(getDependencies(), actor, number, { from, to: notes });
  }, keepsForm);
}
