import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { changeProducts, findImage, lockProduct } from "./change-products";
import type { Dependencies } from "./dependencies";
import { readImage } from "./image-input";
import { requirePermission } from "./permissions";
import { MAX_IMAGES, tooManyImages } from "./product-image-limit";
import { RefusedError } from "./refused-error";
import { keepImage } from "./replace-image";
import type { StaffMember } from "./staff-member";
import { tidyText } from "./text-input";
import { productImage } from "@/server/db/schema";

const descriptionInput = tidyText.pipe(
  z.string().max(250, "Use at most 250 characters for the description of an image."),
);

/** Takes the content of an image file as another image of a Product, after those it has. */
export async function addProductImage(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  bytes: Uint8Array,
) {
  // Also asked for below, but by then the file would be saved.
  requirePermission(actor, "products:manage");
  await keepImage(dependencies.images, readImage(bytes), (url) =>
    changeProducts(dependencies, actor, async (tx) => {
      const { name, images } = await lockProduct(tx, productId);
      if (images.length >= MAX_IMAGES) throw new RefusedError(tooManyImages);
      const [last] = await tx
        .select({ position: sql<number>`coalesce(max(${productImage.position}), -1)` })
        .from(productImage)
        .where(eq(productImage.productId, productId));
      const position = last!.position + 1;
      await tx.insert(productImage).values({ id: randomUUID(), productId, url, position });
      return [{ kind: "product-image-added", name }];
    }),
  );
}

/** Removes an image of a Product, along with its file. */
export async function removeProductImage(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  id: string,
) {
  await changeProducts(dependencies, actor, async (tx, removeFiles) => {
    const product = await lockProduct(tx, productId);
    const { url } = findImage(product, id);
    await tx.delete(productImage).where(eq(productImage.id, id));
    removeFiles([url]);
    return [{ kind: "product-image-removed", name: product.name }];
  });
}

/** Says what an image shows, for whoever cannot see it. Nothing takes the description away. */
export async function describeProductImage(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  id: string,
  input: string,
) {
  await changeProducts(dependencies, actor, async (tx) => {
    const description = descriptionInput.parse(input);
    const product = await lockProduct(tx, productId);
    if (findImage(product, id).description === description) return [];
    await tx.update(productImage).set({ description }).where(eq(productImage.id, id));
    return [{ kind: "product-image-described", name: product.name }];
  });
}

export type ImageOrder = {
  /** The ids of the images in the order they were in when the change was thought up. */
  from: string[];
  /** The same ones in the order they should be in. */
  to: string[];
};

/** Puts the images of a Product in another order. */
export async function reorderProductImages(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  { from, to }: ImageOrder,
) {
  await changeProducts(dependencies, actor, async (tx) => {
    const { name, images } = await lockProduct(tx, productId);
    const before = images.map(({ id }) => id);
    if (isDeepStrictEqual(to, before)) return [];
    if (!isDeepStrictEqual(from, before) || !isDeepStrictEqual(to.toSorted(), from.toSorted())) {
      throw new RefusedError("The images have just changed, so their order was not. Try again.");
    }
    for (const [position, id] of to.entries()) {
      await tx.update(productImage).set({ position }).where(eq(productImage.id, id));
    }
    return [{ kind: "product-images-reordered", name }];
  });
}
