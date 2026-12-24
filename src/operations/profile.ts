import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Dependencies } from "./dependencies";
import { readImage, type Image } from "./image-input";
import { replaceImage } from "./replace-image";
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

async function setPhoto(dependencies: Dependencies, actor: StaffMember, photo?: Image) {
  await replaceImage(dependencies, photo, async (tx, image) => {
    const isActor = eq(staffMember.id, actor.id);
    const [before] = await tx
      .select({ image: staffMember.image })
      .from(staffMember)
      .where(isActor)
      .for("update");
    await tx.update(staffMember).set({ image, updatedAt: dependencies.clock.now() }).where(isActor);
    return before?.image;
  });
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
