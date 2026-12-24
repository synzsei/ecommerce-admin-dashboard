import { z } from "zod";
import { cornerRadii, themePresets, type DefaultAppearance } from "./appearance";
import type { Dependencies } from "./dependencies";
import { requirePermission } from "./permissions";
import type { StaffMember } from "./staff-member";
import { store } from "@/server/db/schema";

const defaultAppearanceInput = z.object({
  preset: z.enum(themePresets),
  radius: z.enum(cornerRadii),
});

/** What new Staff Members start with. */
export async function getDefaultAppearance(
  { db }: Dependencies,
  _actor: StaffMember,
): Promise<DefaultAppearance> {
  const [found] = await db
    .select({ preset: store.defaultThemePreset, radius: store.defaultCornerRadius })
    .from(store);
  if (!found) throw new Error("The Store has not been set up. Run the setup script first.");
  return found;
}

/** Changes what new Staff Members start with. Everyone who is already there keeps their own. */
export async function changeDefaultAppearance(
  { db }: Dependencies,
  actor: StaffMember,
  input: DefaultAppearance,
) {
  requirePermission(actor, "appearance:set-default");
  const { preset, radius } = defaultAppearanceInput.parse(input);
  await db.update(store).set({ defaultThemePreset: preset, defaultCornerRadius: radius });
}
