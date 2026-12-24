"use server";

import { makeChange } from "@/app/make-change";
import { inviteStaffMember, resendInvitation, revokeInvitation } from "@/operations/invitations";
import type { Role } from "@/operations/roles";
import { changeRole, deactivate, reactivate } from "@/operations/staff";
import { getDependencies } from "@/server/dependencies";

export async function invite(input: { email: string; role: Role }) {
  return makeChange((actor) => inviteStaffMember(getDependencies(), actor, input));
}

export async function resend(id: string) {
  return makeChange((actor) => resendInvitation(getDependencies(), actor, id));
}

export async function revoke(id: string) {
  return makeChange((actor) => revokeInvitation(getDependencies(), actor, id));
}

export async function changeStaffRole(id: string, role: Role) {
  return makeChange((actor) => changeRole(getDependencies(), actor, id, role));
}

export async function deactivateStaffMember(id: string) {
  return makeChange((actor) => deactivate(getDependencies(), actor, id));
}

export async function reactivateStaffMember(id: string) {
  return makeChange((actor) => reactivate(getDependencies(), actor, id));
}
