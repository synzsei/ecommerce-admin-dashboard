"use server";

import { makeChange } from "@/app/make-change";
import { createCategory, deleteCategory, renameCategory } from "@/operations/categories";
import { getDependencies } from "@/server/dependencies";

export async function create(name: string) {
  return makeChange((actor) => createCategory(getDependencies(), actor, name));
}

export async function rename(id: string, name: string) {
  return makeChange((actor) => renameCategory(getDependencies(), actor, id, name), {
    // The form is in the row of the Category, which may be gone.
    refreshesAfterRefusal: false,
  });
}

export async function remove(id: string) {
  return makeChange((actor) => deleteCategory(getDependencies(), actor, id));
}
