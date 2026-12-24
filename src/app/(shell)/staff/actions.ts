"use server";

import { refresh } from "next/cache";
import { attempt } from "@/app/attempt";
import { inviteStaffMember, resendInvitation, revokeInvitation } from "@/operations/invitations";
import type { Role } from "@/operations/roles";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";

export async function invite(input: { email: string; role: Role }) {
  const actor = await requireActingStaffMember();
  const outcome = await attempt(() => inviteStaffMember(getDependencies(), actor, input));
  refresh();
  return outcome;
}

export async function resend(id: string) {
  const actor = await requireActingStaffMember();
  const outcome = await attempt(() => resendInvitation(getDependencies(), actor, id));
  refresh();
  return outcome;
}

export async function revoke(id: string) {
  const actor = await requireActingStaffMember();
  const outcome = await attempt(() => revokeInvitation(getDependencies(), actor, id));
  refresh();
  return outcome;
}
