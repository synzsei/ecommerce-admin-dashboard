"use server";

import { refresh } from "next/cache";
import { attempt } from "@/app/attempt";
import { inviteStaffMember, resendInvitation, revokeInvitation } from "@/operations/invitations";
import type { Role } from "@/operations/roles";
import { changeRole, deactivate, reactivate } from "@/operations/staff";
import type { StaffMember } from "@/operations/staff-member";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";

async function change(work: (actor: StaffMember) => Promise<void>) {
  const actor = await requireActingStaffMember();
  const outcome = await attempt(() => work(actor));
  // Also after a refusal, which may mean that the page was out of date.
  refresh();
  return outcome;
}

export async function invite(input: { email: string; role: Role }) {
  return change((actor) => inviteStaffMember(getDependencies(), actor, input));
}

export async function resend(id: string) {
  return change((actor) => resendInvitation(getDependencies(), actor, id));
}

export async function revoke(id: string) {
  return change((actor) => revokeInvitation(getDependencies(), actor, id));
}

export async function giveRole(id: string, role: Role) {
  return change((actor) => changeRole(getDependencies(), actor, id, role));
}

export async function endAccess(id: string) {
  return change((actor) => deactivate(getDependencies(), actor, id));
}

export async function restoreAccess(id: string) {
  return change((actor) => reactivate(getDependencies(), actor, id));
}
