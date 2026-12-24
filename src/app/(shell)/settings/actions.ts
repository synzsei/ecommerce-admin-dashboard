"use server";

import { makeChange } from "@/app/make-change";
import { readImageForm } from "@/app/read-image-form";
import * as storeSettings from "@/operations/store-settings";
import { getDependencies } from "@/server/dependencies";

export async function changeStoreSettings(changes: storeSettings.StoreSettingsInput) {
  return makeChange((actor) =>
    storeSettings.changeStoreSettings(getDependencies(), actor, changes),
  );
}

export async function changeLogo(form: FormData) {
  return makeChange(async (actor) =>
    storeSettings.changeLogo(getDependencies(), actor, await readImageForm(form)),
  );
}

export async function removeLogo() {
  return makeChange((actor) => storeSettings.removeLogo(getDependencies(), actor));
}
