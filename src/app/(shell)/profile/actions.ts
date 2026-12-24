"use server";

import { refresh } from "next/cache";
import { attempt } from "@/app/attempt";
import * as ownPassword from "@/operations/own-password";
import * as profile from "@/operations/profile";
import * as sessions from "@/operations/sessions";
import * as twoFactor from "@/operations/two-factor";
import { requireActingStaffMember, requireSignedIn } from "@/server/acting-staff-member";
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

/** What an authenticator app needs. It changes nothing yet. */
export async function startTwoFactorSetup() {
  return twoFactor.startTwoFactorSetup(getDependencies(), await requireActingStaffMember());
}

/** For a change that makes backup codes, which only this one answer ever holds. */
async function changeBackupCodes(
  change: (actor: SignedIn["actor"]) => Promise<{ backupCodes: string[] }>,
) {
  let backupCodes: string[] | undefined;
  const outcome = await changeOwn(async ({ actor }) => {
    ({ backupCodes } = await change(actor));
  });
  return { ...outcome, backupCodes };
}

export async function turnOnTwoFactor(input: { key: string; code: string; password: string }) {
  return changeBackupCodes((actor) => twoFactor.turnOnTwoFactor(getDependencies(), actor, input));
}

export async function replaceBackupCodes(password: string) {
  return changeBackupCodes((actor) =>
    twoFactor.replaceBackupCodes(getDependencies(), actor, { password }),
  );
}

export async function turnOffTwoFactor(password: string) {
  return changeOwn(({ actor }) =>
    twoFactor.turnOffTwoFactor(getDependencies(), actor, { password }),
  );
}
