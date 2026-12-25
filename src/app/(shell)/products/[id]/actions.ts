"use server";

import { makeChange } from "@/app/make-change";
import { readImageForm } from "@/app/read-image-form";
import {
  addProductImage,
  describeProductImage,
  removeProductImage,
  reorderProductImages,
  type ImageOrder,
} from "@/operations/product-images";
import {
  addVariant,
  changeOptions,
  changeVariant,
  removeVariant,
  setVariantOnSale,
  setVariantPrices,
  type OptionsChange,
  type PricesInput,
  type VariantInput,
} from "@/operations/variants";
import { getDependencies } from "@/server/dependencies";

/** What was typed stays after a refusal, also if the Product is gone. */
const keepsForm = { refreshesAfterRefusal: false };

export async function saveOptions(productId: string, change: OptionsChange) {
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

export async function setPrices(productId: string, ids: string[], prices: PricesInput) {
  return makeChange(
    (actor) => setVariantPrices(getDependencies(), actor, productId, ids, prices),
    keepsForm,
  );
}

export async function setOnSale(productId: string, id: string, isOnSale: boolean) {
  return makeChange((actor) => setVariantOnSale(getDependencies(), actor, productId, id, isOnSale));
}

export async function remove(productId: string, id: string) {
  return makeChange((actor) => removeVariant(getDependencies(), actor, productId, id));
}

export async function addMissing(productId: string, valueIds: string[]) {
  return makeChange((actor) => addVariant(getDependencies(), actor, productId, valueIds));
}

export async function addImage(productId: string, form: FormData) {
  return makeChange(async (actor) =>
    addProductImage(getDependencies(), actor, productId, await readImageForm(form)),
  );
}

export async function describeImage(productId: string, id: string, description: string) {
  return makeChange(
    (actor) => describeProductImage(getDependencies(), actor, productId, id, description),
    keepsForm,
  );
}

export async function saveImageOrder(productId: string, order: ImageOrder) {
  return makeChange((actor) => reorderProductImages(getDependencies(), actor, productId, order));
}

export async function removeImage(productId: string, id: string) {
  return makeChange(
    (actor) => removeProductImage(getDependencies(), actor, productId, id),
    keepsForm,
  );
}
