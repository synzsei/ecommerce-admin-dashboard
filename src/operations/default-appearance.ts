import { ne, or } from "drizzle-orm";
import { z } from "zod";
import { recordActivity } from "./activity";
import { cornerRadii, themePresets, type DefaultAppearance } from "./appearance";
import type { Dependencies } from "./dependencies";
import { requirePermission } from "./permissions";
import type { StaffMember } from "./staff-member";
import type { Database, Transaction } from "@/server/db/database";
import { store } from "@/server/db/schema";

export const defaultAppearanceInput = z.object({
  preset: z.enum(themePresets),
  radius: z.enum(cornerRadii),
});

/** What new Staff Members start with. */
export async function getDefaultAppearance({ db }: Dependencies, _actor: StaffMember) {
  return readDefaultAppearance(db);
}

/** For operations that need it halfway through a transaction. */
export async function readDefaultAppearance(
  db: Database | Transaction,
): Promise<DefaultAppearance> {
  const [found] = await db
    .select({ preset: store.defaultThemePreset, radius: store.defaultCornerRadius })
    .from(store);
  if (!found) throw new Error("The Store has not been set up. Run the setup script first.");
  return found;
}

/** Changes what new Staff Members start with. Everyone who is already there keeps their own. */
export async function changeDefaultAppearance(
  { db, clock }: Dependencies,
  actor: StaffMember,
  input: DefaultAppearance,
) {
  requirePermission(actor, "appearance:set-default");
  const { preset, radius } = defaultAppearanceInput.parse(input);
  await db.transaction(async (tx) => {
    const changed = await tx
      .update(store)
      .set({ defaultThemePreset: preset, defaultCornerRadius: radius })
      .where(or(ne(store.defaultThemePreset, preset), ne(store.defaultCornerRadius, radius)))
      .returning({ id: store.id });
    if (changed.length === 0) return;
    const what = { kind: "default-appearance-changed", preset, radius } as const;
    await recordActivity({ db: tx, clock }, actor, what);
  });
}
