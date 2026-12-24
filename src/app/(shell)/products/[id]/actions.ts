"use server";

import { makeChange } from "@/app/make-change";
import {
  addVariant,
  changeOptions,
  changeVariant,
  removeVariant,
  setVariantOnSale,
  setVariantPrices,
  type VariantInput,
} from "@/operations/variants";
import { getDependencies } from "@/server/dependencies";

/** What was typed stays after a refusal, also if the Product is gone. */
const keepsForm = { refreshesAfterRefusal: false };

export async function saveOptions(productId: string, change: Parameters<typeof changeOptions>[3]) {
  return makeChange(
    (actor) => changeOptions(getDependencies(), actor, productId, change),
    keepsForm,
  );
}

export async function saveVariant(productId: string, id: string, changes: Partial<VariantInput>) {
  return makeChange(
    (actor) => changeVariant(getDependencies(), actor, productId, id, changes),
    keepsForm,
  );
}

export async function setPrices(
  productId: string,
  ids: string[],
  prices: Parameters<typeof setVariantPrices>[4],
) {
  return makeChange(
    (actor) => setVariantPrices(getDependencies(), actor, productId, ids, prices),
    keepsForm,
  );
}

export async function setOnSale(productId: string, id: string, isOnSale: boolean) {
  return makeChange((actor) => setVariantOnSale(getDependencies(), actor, productId, id, isOnSale));
}

export async function removeOne(productId: string, id: string) {
  return makeChange((actor) => removeVariant(getDependencies(), actor, productId, id));
}

export async function addOne(productId: string, valueIds: string[]) {
  return makeChange((actor) => addVariant(getDependencies(), actor, productId, valueIds));
}
