"use server";

import { refresh } from "next/cache";
import { attempt } from "@/app/attempt";
import * as ownPassword from "@/operations/own-password";
import * as profile from "@/operations/profile";
import * as sessions from "@/operations/sessions";
import { requireSignedIn } from "@/server/acting-staff-member";
import type { SignedIn } from "@/server/auth";
import { getDependencies } from "@/server/dependencies";

async function changeOwn(change: (signedIn: SignedIn) => Promise<void>) {
  const signedIn = await requireSignedIn();
  const outcome = await attempt(() => change(signedIn));
  // The layout too, because the rail shows who is signed in.
  refresh();
  return outcome;
}

export async function changeName(name: string) {
  return changeOwn(({ actor }) => profile.changeName(getDependencies(), actor, { name }));
}

/** The file is sent as "photo". */
export async function changePhoto(form: FormData) {
  return changeOwn(async ({ actor }) => {
    const file = form.get("photo");
    const content = file instanceof File ? await file.arrayBuffer() : new ArrayBuffer();
    await profile.changePhoto(getDependencies(), actor, new Uint8Array(content));
  });
}

export async function removePhoto() {
  return changeOwn(({ actor }) => profile.removePhoto(getDependencies(), actor));
}

export async function changePassword(input: { currentPassword: string; newPassword: string }) {
  return changeOwn(({ actor, sessionId }) =>
    ownPassword.changePassword(getDependencies(), actor, { ...input, sessionId }),
  );
}

/** Ending the session in use leads to sign-in, as does everything without a session. */
export async function endSession(id: string) {
  return changeOwn(({ actor }) => sessions.endSession(getDependencies(), actor, id));
}
