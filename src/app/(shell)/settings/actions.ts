"use server";

import { refresh } from "next/cache";
import { attempt } from "@/app/attempt";
import { readImageForm } from "@/app/read-image-form";
import type { StaffMember } from "@/operations/staff-member";
import * as storeSettings from "@/operations/store-settings";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";

async function changeStore(change: (actor: StaffMember) => Promise<void>) {
  const actor = await requireActingStaffMember();
  const outcome = await attempt(() => change(actor));
  // The layout too, because it shows the Store's name and logo.
  refresh();
  return outcome;
}

/** Changes the settings whose fields are in the form. */
export async function changeStoreSettings(form: FormData) {
  const typed = Object.fromEntries([...form].map(([name, value]) => [name, String(value)]));
  return changeStore((actor) => storeSettings.changeStoreSettings(getDependencies(), actor, typed));
}

export async function changeLogo(form: FormData) {
  return changeStore(async (actor) =>
    storeSettings.changeLogo(getDependencies(), actor, await readImageForm(form)),
  );
}

export async function removeLogo() {
  return changeStore((actor) => storeSettings.removeLogo(getDependencies(), actor));
}
