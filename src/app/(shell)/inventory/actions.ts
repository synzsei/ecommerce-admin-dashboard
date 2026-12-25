"use server";

import { makeChange } from "@/app/make-change";
import {
  changeThreshold,
  recordMovement,
  type MovementInput,
  type ThresholdInput,
} from "@/operations/inventory";
import { getDependencies } from "@/server/dependencies";

/** What was typed stays after a refusal, also if the Variant is gone. */
const keepsForm = { refreshesAfterRefusal: false };

export async function record(variantId: string, movement: MovementInput) {
  return makeChange(
    (actor) => recordMovement(getDependencies(), actor, variantId, movement),
    keepsForm,
  );
}

export async function saveThreshold(variantId: string, change: ThresholdInput) {
  return makeChange(
    (actor) => changeThreshold(getDependencies(), actor, variantId, change),
    keepsForm,
  );
}
