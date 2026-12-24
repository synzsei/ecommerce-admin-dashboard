"use server";

import { makeChange } from "@/app/make-change";
import type { Outcome } from "@/app/outcome";
import {
  activateProduct,
  archiveProducts,
  changeProduct,
  createProduct,
  deleteProduct,
  type ProductInput,
} from "@/operations/products";
import { getDependencies } from "@/server/dependencies";

/** Also returns the id of the new Product, for opening its page. */
export async function create(input: ProductInput): Promise<Outcome & { id?: string }> {
  let id: string | undefined;
  const outcome = await makeChange(async (actor) => {
    id = await createProduct(getDependencies(), actor, input);
  });
  return { ...outcome, id };
}

export async function change(id: string, changes: Partial<ProductInput>) {
  return makeChange((actor) => changeProduct(getDependencies(), actor, id, changes), {
    // The Product may be gone, and with it the page that says so.
    refreshesAfterRefusal: false,
  });
}

export async function activate(id: string) {
  return makeChange((actor) => activateProduct(getDependencies(), actor, id), {
    refreshesAfterRefusal: false,
  });
}

export async function archive(ids: string[]) {
  return makeChange((actor) => archiveProducts(getDependencies(), actor, ids));
}

export async function remove(id: string) {
  return makeChange((actor) => deleteProduct(getDependencies(), actor, id), {
    refreshesAfterSuccess: false,
  });
}
