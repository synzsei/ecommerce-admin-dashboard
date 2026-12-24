import { cache } from "react";
import { initialAppearance } from "@/operations/appearance";
import { getAppearance } from "@/operations/change-appearance";
import { findActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";

/** How to draw this page: as the acting Staff Member chose. Looked up once per request. */
export const readAppearance = cache(async () => {
  const actor = await findActingStaffMember();
  return actor ? getAppearance(getDependencies(), actor) : initialAppearance;
});
