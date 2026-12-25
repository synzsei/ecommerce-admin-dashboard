import { expect } from "vitest";
import { listActivity } from "@/operations/activity";
import type { Dependencies } from "@/operations/dependencies";
import {
  addProductImage,
  describeProductImage,
  removeProductImage,
  reorderProductImages,
} from "@/operations/product-images";
import { NotAllowedError } from "@/operations/permissions";
import { deleteProduct, getProduct, listProducts } from "@/operations/products";
import { RefusedError } from "@/operations/refused-error";
import { deactivate } from "@/operations/staff";
import type { StaffMember } from "@/operations/staff-member";
import { changeVariant } from "@/operations/variants";
import { gif, jpeg, ofSize, png, webp } from "../support/images";
import { test } from "../support/operations";
import { addCategory, addProduct, join, setOptions, setUpFernway } from "../support/store";

/** Creates an oak table, in a Category of its own, and returns its id. */
async function addTable(dependencies: Dependencies, actor: StaffMember) {
  const categoryId = await addCategory(dependencies, actor, "Furniture");
  return addProduct(dependencies, actor, { name: "Oak table", categoryId });
}

const readImages = async (dependencies: Dependencies, actor: StaffMember, id: string) =>
  (await getProduct(dependencies, actor, id))!.images;

/** Adds these images, in order, and returns them as they were saved. */
async function addImages(
  dependencies: Dependencies,
  actor: StaffMember,
  id: string,
  files: Uint8Array[],
) {
  for (const bytes of files) await addProductImage(dependencies, actor, id, bytes);
  return readImages(dependencies, actor, id);
}

const readLog = async (dependencies: Dependencies, owner: StaffMember) =>
  (await listActivity(dependencies, owner)).entries.map(({ description }) => description);

test("images are kept in the order they are added, and the first stands for the Product", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addTable(dependencies, ada);
  const readMain = async () => (await listProducts(dependencies, ada)).rows[0]!.image;
  expect(await readImages(dependencies, ada, id)).toEqual([]);
  expect(await readMain()).toBeNull();

  await addProductImage(dependencies, ada, id, png);
  await addProductImage(dependencies, ada, id, webp);

  const images = await readImages(dependencies, ada, id);
  const { images: files } = dependencies.images;
  expect(images.map(({ url }) => files.get(url)?.bytes)).toEqual([png, webp]);
  expect(images.map(({ description }) => description)).toEqual(["", ""]);
  expect(await readMain()).toBe(images[0]!.url);
  expect((await readLog(dependencies, ada)).slice(0, 2)).toEqual([
    "Added an image to Oak table",
    "Added an image to Oak table",
  ]);
});

test("a ninth image is refused, also when several are added at the same moment", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addTable(dependencies, ada);
  const add = () => addProductImage(dependencies, ada, id, png);
  for (let count = 1; count <= 6; count++) await add();

  const outcomes = await Promise.allSettled([add(), add(), add(), add()]);

  const refusals = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
  expect(refusals).toEqual([expect.any(RefusedError), expect.any(RefusedError)]);
  expect(refusals[0].message).toBe("A Product can have at most 8 images.");
  const images = await readImages(dependencies, ada, id);
  expect(images).toHaveLength(8);
  // Nothing is left of those that were refused.
  expect([...dependencies.images.images.keys()].toSorted()).toEqual(
    images.map(({ url }) => url).toSorted(),
  );
});

test("an image that cannot be used is refused, and so is whoever may not add one", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const id = await addTable(dependencies, ada);
  const log = await listActivity(dependencies, ada);

  await expect(addProductImage(dependencies, ada, id, gif)).rejects.toThrow(
    "Use a JPEG, PNG or WebP image.",
  );
  await expect(addProductImage(dependencies, ada, id, ofSize(4 * 1024 * 1024 + 1))).rejects.toThrow(
    "Use an image of at most 4 MB.",
  );
  await expect(addProductImage(dependencies, ada, "made-up", png)).rejects.toThrow(
    "This Product no longer exists.",
  );
  // Refused before anything is done with the file.
  await expect(addProductImage(dependencies, support, id, gif)).rejects.toThrow(NotAllowedError);

  expect(await readImages(dependencies, support, id)).toEqual([]);
  expect(dependencies.images.images.size).toBe(0);
  expect(await listActivity(dependencies, ada)).toEqual(log);
});

test("removing an image removes its file, and the next one stands for the Product", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addTable(dependencies, ada);
  const [first, second, third] = await addImages(dependencies, ada, id, [png, webp, jpeg]);
  const files = () => [...dependencies.images.images.keys()];

  await removeProductImage(dependencies, ada, id, first!.id);

  expect(await readImages(dependencies, ada, id)).toEqual([second, third]);
  expect(files()).toEqual([second!.url, third!.url]);
  expect((await listProducts(dependencies, ada)).rows).toMatchObject([{ image: second!.url }]);
  expect((await readLog(dependencies, ada))[0]).toBe("Removed an image from Oak table");
  await expect(removeProductImage(dependencies, ada, id, first!.id)).rejects.toThrow(
    "This image no longer exists.",
  );

  // Another one goes to the end, whatever was removed.
  const images = await addImages(dependencies, ada, id, [png]);
  expect(images.slice(0, 2)).toEqual([second, third]);
  expect(images).toHaveLength(3);
});

test("deleting a Product removes the files of its images, and nobody else's", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addTable(dependencies, ada);
  const categoryId = await addCategory(dependencies, ada, "Lighting");
  const lamp = await addProduct(dependencies, ada, { name: "Lamp", categoryId });
  await addImages(dependencies, ada, id, [png, webp]);
  const [kept] = await addImages(dependencies, ada, lamp, [jpeg]);

  await deleteProduct(dependencies, ada, id);

  expect([...dependencies.images.images.keys()]).toEqual([kept!.url]);
});

test("images stay when their files cannot be removed, or the change is refused", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const id = await addTable(dependencies, ada);
  const images = await addImages(dependencies, ada, id, [png, webp]);
  const remove = () => Promise.reject(new Error("Not today."));
  const stuck = { ...dependencies, images: { ...dependencies.images, remove } };
  const [{ id: imageId }] = images as [(typeof images)[number]];

  await expect(removeProductImage(stuck, ada, id, imageId)).rejects.toThrow("Not today.");
  await expect(deleteProduct(stuck, ada, id)).rejects.toThrow("Not today.");
  // They lose their access after the request began.
  await deactivate(dependencies, ada, manager.id);
  await expect(removeProductImage(dependencies, manager, id, imageId)).rejects.toThrow(
    RefusedError,
  );
  await expect(deleteProduct(dependencies, manager, id)).rejects.toThrow(RefusedError);

  expect(await readImages(dependencies, ada, id)).toEqual(images);
  expect([...dependencies.images.images.keys()]).toEqual(images.map(({ url }) => url));
});

test("the images can be put in another order, unless they have changed in the meantime", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addTable(dependencies, ada);
  const [first, second, third] = await addImages(dependencies, ada, id, [png, webp, jpeg]);
  const idsOf = (images: ({ id: string } | undefined)[]) => images.map((image) => image!.id);
  const reorder = (from: ({ id: string } | undefined)[], ...to: ({ id: string } | undefined)[]) =>
    reorderProductImages(dependencies, ada, id, { from: idsOf(from), to: idsOf(to) });

  await reorder([first, second, third], third, first, second);
  await reorder([third, first, second], third, first, second);

  expect(await readImages(dependencies, ada, id)).toEqual([third, first, second]);
  expect((await listProducts(dependencies, ada)).rows).toMatchObject([{ image: third!.url }]);
  // Only once, because the second time changed nothing.
  expect((await readLog(dependencies, ada)).slice(0, 2)).toEqual([
    "Reordered the images of Oak table",
    "Added an image to Oak table",
  ]);
  for (const order of [
    [first, second],
    [first, second, second],
    [first, second, third, third],
    [first, second, { id: "made-up" }],
  ]) {
    await expect(reorder([third, first, second], ...order)).rejects.toThrow(
      "The images have just changed, so their order was not. Try again.",
    );
  }
  // Whoever still sees the old order would undo the new one without knowing.
  await expect(reorder([first, second, third], first, third, second)).rejects.toThrow(
    "The images have just changed, so their order was not. Try again.",
  );
  expect(await readImages(dependencies, ada, id)).toEqual([third, first, second]);
});

test("an image is described for whoever cannot see it", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const id = await addTable(dependencies, ada);
  const [first, second] = await addImages(dependencies, ada, id, [png, webp]);
  const describe = (text: string, imageId = second!.id) =>
    describeProductImage(dependencies, ada, id, imageId, text);
  const readDescriptions = async () =>
    (await readImages(dependencies, ada, id)).map(({ description }) => description);

  await describe("  The table from\nabove ");
  await describe("The table from above");

  expect(await readDescriptions()).toEqual(["", "The table from above"]);
  expect((await readLog(dependencies, ada)).slice(0, 2)).toEqual([
    "Changed the description of an image of Oak table",
    "Added an image to Oak table",
  ]);
  await expect(describe("x".repeat(251))).rejects.toThrow(
    "Use at most 250 characters for the description of an image.",
  );
  await expect(describe("A table", "made-up")).rejects.toThrow("This image no longer exists.");

  await describe("x".repeat(250), first!.id);
  await describe(" ");
  expect(await readDescriptions()).toEqual(["x".repeat(250), ""]);
});

test("Support sees the images of a Product but cannot change them", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const id = await addTable(dependencies, ada);
  const images = await addImages(dependencies, ada, id, [png, webp]);
  const [imageId, otherId] = images.map(({ id }) => id) as [string, string];

  for (const change of [
    describeProductImage(dependencies, support, id, imageId, "A table"),
    reorderProductImages(dependencies, support, id, {
      from: [imageId, otherId],
      to: [otherId, imageId],
    }),
    removeProductImage(dependencies, support, id, imageId),
  ]) {
    await expect(change).rejects.toThrow(NotAllowedError);
  }

  expect(await readImages(dependencies, support, id)).toEqual(images);
});

/** The address of the image that each Variant shows, by the name of the Variant. */
async function readVariantImages(dependencies: Dependencies, actor: StaffMember, id: string) {
  const { variants } = (await getProduct(dependencies, actor, id))!;
  return Object.fromEntries(variants.map(({ name, image }) => [name, image?.url]));
}

/** Gives the Variant with this name an image of its own, or with "" none. */
async function setVariantImage(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  name: string,
  imageId: string,
) {
  const { variants } = (await getProduct(dependencies, actor, productId))!;
  const { id } = variants.find((variant) => variant.name === name)!;
  await changeVariant(dependencies, actor, productId, id, { imageId });
}

test("a Variant shows its own image, or else the Product's main one", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const id = await addTable(dependencies, ada);
  await setOptions(dependencies, ada, id, { Color: ["Oak", "Walnut"] });
  expect(await readVariantImages(dependencies, ada, id)).toEqual({
    Oak: undefined,
    Walnut: undefined,
  });
  const [first, second, third] = await addImages(dependencies, ada, id, [png, webp, jpeg]);
  const set = (name: string, imageId: string) =>
    setVariantImage(dependencies, ada, id, name, imageId);
  const read = () => readVariantImages(dependencies, ada, id);
  expect(await read()).toEqual({ Oak: first!.url, Walnut: first!.url });

  await set("Walnut", second!.id);
  await set("Walnut", second!.id);
  expect(await read()).toEqual({ Oak: first!.url, Walnut: second!.url });
  await reorderProductImages(dependencies, ada, id, {
    from: [first!.id, second!.id, third!.id],
    to: [third!.id, second!.id, first!.id],
  });
  expect(await read()).toEqual({ Oak: third!.url, Walnut: second!.url });

  await set("Walnut", "");
  expect(await read()).toEqual({ Oak: third!.url, Walnut: third!.url });
  expect((await readLog(dependencies, ada)).slice(0, 4)).toEqual([
    "Removed the image of its own from Oak table, Walnut",
    "Reordered the images of Oak table",
    "Changed the image of Oak table, Walnut",
    "Added an image to Oak table",
  ]);

  // Also once its own is gone.
  await set("Walnut", second!.id);
  await removeProductImage(dependencies, ada, id, second!.id);
  expect(await read()).toEqual({ Oak: third!.url, Walnut: third!.url });
});

test("a Variant can only be given an image of its own Product", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const id = await addTable(dependencies, ada);
  await setOptions(dependencies, ada, id, { Color: ["Oak", "Walnut"] });
  const [main] = await addImages(dependencies, ada, id, [png]);
  const categoryId = await addCategory(dependencies, ada, "Lighting");
  const lamp = await addProduct(dependencies, ada, { name: "Lamp", categoryId });
  const [other] = await addImages(dependencies, ada, lamp, [jpeg]);

  for (const imageId of [other!.id, "made-up"]) {
    await expect(setVariantImage(dependencies, ada, id, "Oak", imageId)).rejects.toThrow(
      "This image no longer exists.",
    );
  }

  expect(await readVariantImages(dependencies, ada, id)).toEqual({
    Oak: main!.url,
    Walnut: main!.url,
  });
});

test("a new Option leaves the image of a Variant on all that it makes of it", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addTable(dependencies, ada);
  const [main, walnut] = await addImages(dependencies, ada, id, [png, webp]);
  await setOptions(dependencies, ada, id, { Color: ["Walnut"] });
  await setVariantImage(dependencies, ada, id, "Walnut", walnut!.id);

  // Another color surely looks different.
  await setOptions(dependencies, ada, id, { Color: ["Walnut", "Oak"], Size: ["S", "L"] });
  expect(await readVariantImages(dependencies, ada, id)).toEqual({
    "Walnut, S": walnut!.url,
    "Walnut, L": walnut!.url,
    "Oak, S": main!.url,
    "Oak, L": main!.url,
  });

  // Without Options, there is no way to see or change what a Variant has of its own.
  await setOptions(dependencies, ada, id, {});
  expect(await readVariantImages(dependencies, ada, id)).toEqual({ "": main!.url });
});
