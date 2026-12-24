"use server";

import { refresh } from "next/cache";
import { attempt } from "@/app/attempt";
import { inviteStaffMember, resendInvitation, revokeInvitation } from "@/operations/invitations";
import type { Role } from "@/operations/roles";
import { changeRole, deactivate, reactivate } from "@/operations/staff";
import type { StaffMember } from "@/operations/staff-member";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";

async function changeStaff(change: (actor: StaffMember) => Promise<void>) {
  const actor = await requireActingStaffMember();
  const outcome = await attempt(() => change(actor));
  // Also after a refusal, which may mean that the page was out of date.
  refresh();
  return outcome;
}

export async function invite(input: { email: string; role: Role }) {
  return changeStaff((actor) => inviteStaffMember(getDependencies(), actor, input));
}

export async function resend(id: string) {
  return changeStaff((actor) => resendInvitation(getDependencies(), actor, id));
}

export async function revoke(id: string) {
  return changeStaff((actor) => revokeInvitation(getDependencies(), actor, id));
}

export async function changeStaffRole(id: string, role: Role) {
  return changeStaff((actor) => changeRole(getDependencies(), actor, id, role));
}

export async function deactivateStaffMember(id: string) {
  return changeStaff((actor) => deactivate(getDependencies(), actor, id));
}

export async function reactivateStaffMember(id: string) {
  return changeStaff((actor) => reactivate(getDependencies(), actor, id));
}
