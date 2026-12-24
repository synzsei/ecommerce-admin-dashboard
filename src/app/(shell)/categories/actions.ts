"use server";

import { refresh } from "next/cache";
import { attempt } from "@/app/attempt";
import { createCategory, deleteCategory, renameCategory } from "@/operations/categories";
import type { StaffMember } from "@/operations/staff-member";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";

async function changeCategories(change: (actor: StaffMember) => Promise<void>) {
  const actor = await requireActingStaffMember();
  const outcome = await attempt(() => change(actor));
  // Also after a refusal, which may mean that the page was out of date.
  refresh();
  return outcome;
}

export async function create(name: string) {
  return changeCategories((actor) => createCategory(getDependencies(), actor, name));
}

export async function rename(id: string, name: string) {
  return changeCategories((actor) => renameCategory(getDependencies(), actor, id, name));
}

export async function remove(id: string) {
  return changeCategories((actor) => deleteCategory(getDependencies(), actor, id));
}
