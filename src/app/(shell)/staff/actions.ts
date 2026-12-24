"use server";

import { attemptAsActor } from "@/app/attempt-as-actor";
import { inviteStaffMember, resendInvitation, revokeInvitation } from "@/operations/invitations";
import type { Role } from "@/operations/roles";
import { changeRole, deactivate, reactivate } from "@/operations/staff";
import { getDependencies } from "@/server/dependencies";

export async function invite(input: { email: string; role: Role }) {
  return attemptAsActor((actor) => inviteStaffMember(getDependencies(), actor, input));
}

export async function resend(id: string) {
  return attemptAsActor((actor) => resendInvitation(getDependencies(), actor, id));
}

export async function revoke(id: string) {
  return attemptAsActor((actor) => revokeInvitation(getDependencies(), actor, id));
}

export async function changeStaffRole(id: string, role: Role) {
  return attemptAsActor((actor) => changeRole(getDependencies(), actor, id, role));
}

export async function deactivateStaffMember(id: string) {
  return attemptAsActor((actor) => deactivate(getDependencies(), actor, id));
}

export async function reactivateStaffMember(id: string) {
  return attemptAsActor((actor) => reactivate(getDependencies(), actor, id));
}
