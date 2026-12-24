import { eq } from "drizzle-orm";
import { z } from "zod";
import { cornerRadii, modes, themePresets, type Appearance } from "./appearance";
import type { Dependencies } from "./dependencies";
import type { StaffMember } from "./staff-member";
import { staffMember } from "@/server/db/schema";

const appearanceChanges = z.object({
  preset: z.enum(themePresets).optional(),
  radius: z.enum(cornerRadii).optional(),
  mode: z.enum(modes).optional(),
});

/** How the dashboard looks to the acting Staff Member. */
export async function getAppearance({ db }: Dependencies, actor: StaffMember): Promise<Appearance> {
  const [found] = await db
    .select({
      preset: staffMember.themePreset,
      radius: staffMember.cornerRadius,
      mode: staffMember.mode,
    })
    .from(staffMember)
    .where(eq(staffMember.id, actor.id));
  if (!found) throw new Error("The acting Staff Member does not exist.");
  return found;
}

/** Changes how the dashboard looks to the acting Staff Member. What is left out stays as it is. */
export async function changeAppearance(
  { db, clock }: Dependencies,
  actor: StaffMember,
  changes: Partial<Appearance>,
) {
  const { preset, radius, mode } = appearanceChanges.parse(changes);
  await db
    .update(staffMember)
    .set({ themePreset: preset, cornerRadius: radius, mode, updatedAt: clock.now() })
    .where(eq(staffMember.id, actor.id));
}
