import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Dependencies } from "./dependencies";
import { readImage, type Image } from "./image-input";
import type { StaffMember } from "./staff-member";
import { nameInput } from "./staff-member-input";
import { staffMember } from "@/server/db/schema";

const nameChange = z.object({ name: nameInput });

/** Changes what the acting Staff Member is called, also on what they did before. */
export async function changeName(
  { db, clock }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof nameChange>,
) {
  const { name } = nameChange.parse(input);
  await db
    .update(staffMember)
    .set({ name, updatedAt: clock.now() })
    .where(eq(staffMember.id, actor.id));
}

/** Puts the photo in place of the one before, whose file is removed. */
async function setPhoto({ db, clock, images }: Dependencies, actor: StaffMember, photo?: Image) {
  const added = photo ? await images.save(photo) : null;
  try {
    await db.transaction(async (tx) => {
      const isActor = eq(staffMember.id, actor.id);
      // Locked, so that a simultaneous change waits and then removes the file that this one added.
      const [before] = await tx
        .select({ image: staffMember.image })
        .from(staffMember)
        .where(isActor)
        .for("update");
      await tx
        .update(staffMember)
        .set({ image: added?.url ?? null, updatedAt: clock.now() })
        .where(isActor);
      // Last, so that a file that cannot be removed leaves everything as it was, and nobody is told
      // that their old photo is gone while it is not. They can then try again.
      if (before?.image) await images.remove(before.image);
    });
  } catch (error) {
    if (added) await images.remove(added.url);
    throw error;
  }
}

/** Takes the content of an image file as the acting Staff Member's photo. */
export async function changePhoto(
  dependencies: Dependencies,
  actor: StaffMember,
  bytes: Uint8Array,
) {
  await setPhoto(dependencies, actor, readImage(bytes));
}

export async function removePhoto(dependencies: Dependencies, actor: StaffMember) {
  await setPhoto(dependencies, actor);
}
