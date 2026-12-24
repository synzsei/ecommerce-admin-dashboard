"use server";

import { refresh } from "next/cache";
import type { Appearance, DefaultAppearance } from "@/operations/appearance";
import { changeAppearance } from "@/operations/change-appearance";
import { changeDefaultAppearance } from "@/operations/default-appearance";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";

export async function saveAppearance(changes: Partial<Appearance>) {
  await changeAppearance(getDependencies(), await requireActingStaffMember(), changes);
  refresh();
}

export async function saveDefaultAppearance(appearance: DefaultAppearance) {
  await changeDefaultAppearance(getDependencies(), await requireActingStaffMember(), appearance);
  refresh();
}
