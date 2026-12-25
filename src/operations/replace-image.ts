import type { Dependencies, ImageStorage } from "./dependencies";
import type { Image } from "./image-input";
import type { Transaction } from "@/server/db/database";

/**
 * Saves the file of an image for work that keeps its address in the database. The file is removed
 * again if the work fails.
 */
export async function keepImage(
  images: ImageStorage,
  image: Image,
  work: (url: string) => Promise<void>,
) {
  const { url } = await images.save(image);
  try {
    await work(url);
  } catch (error) {
    await images.remove([url]);
    throw error;
  }
}

/**
 * Puts an image, or none, in place of the one before, whose file is removed. If anything fails,
 * everything stays as it was.
 * `swap` makes the change in the database, and returns the address of the image before. It has to
 * lock the row first, so that a simultaneous change waits and then removes the file that this added.
 */
export async function replaceImage(
  { db, images }: Dependencies,
  image: Image | undefined,
  swap: (tx: Transaction, url: string | null) => Promise<string | null | undefined>,
) {
  const change = (url: string | null) =>
    db.transaction(async (tx) => {
      const before = await swap(tx, url);
      // Last, so that a file that cannot be removed leaves everything as it was, and nobody is told
      // that their old image is gone while it is not. They can then try again.
      if (before) await images.remove([before]);
    });
  await (image ? keepImage(images, image, change) : change(null));
}
