"use server";

import { attemptAsActor } from "@/app/attempt-as-actor";
import { readImageForm } from "@/app/read-image-form";
import * as storeSettings from "@/operations/store-settings";
import { getDependencies } from "@/server/dependencies";

export async function changeStoreSettings(changes: storeSettings.StoreSettingsInput) {
  return attemptAsActor((actor) =>
    storeSettings.changeStoreSettings(getDependencies(), actor, changes),
  );
}

export async function changeLogo(form: FormData) {
  return attemptAsActor(async (actor) =>
    storeSettings.changeLogo(getDependencies(), actor, await readImageForm(form)),
  );
}

export async function removeLogo() {
  return attemptAsActor((actor) => storeSettings.removeLogo(getDependencies(), actor));
}
