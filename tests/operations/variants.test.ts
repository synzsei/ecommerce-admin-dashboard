import { expect } from "vitest";
import { listActivity } from "@/operations/activity";
import type { Dependencies } from "@/operations/dependencies";
import { changeProduct, createProduct, deleteProduct, getProduct } from "@/operations/products";
import { NotAllowedError } from "@/operations/permissions";
import { RefusedError } from "@/operations/refused-error";
import type { StaffMember } from "@/operations/staff-member";
import {
  addVariant,
  changeOptions,
  changeVariant,
  removeVariant,
  setVariantOnSale,
  setVariantPrices,
} from "@/operations/variants";
import { test } from "../support/operations";
import {
  addCategory,
  join,
  orderVariant,
  prepareOrder,
  setOptions,
  setUpFernway,
} from "../support/store";

/** Creates a T-shirt without Options and returns its id. */
async function addShirt(dependencies: Dependencies, actor: StaffMember, values = {}) {
  return createProduct(dependencies, actor, {
    name: "T-shirt",
    description: "",
    categoryId: await addCategory(dependencies, actor, "Clothes"),
    sku: "TEE",
    price: "20",
    compareAtPrice: "25",
    ...values,
  });
}

const readVariants = async (dependencies: Dependencies, actor: StaffMember, id: string) =>
  (await getProduct(dependencies, actor, id))!.variants;

test("adding Options makes a Variant for every combination, and one keeps the SKU and price", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirt(dependencies, ada);
  const [original] = await readVariants(dependencies, ada, id);

  await setOptions(dependencies, ada, id, { Size: ["S", "M"], Color: ["Red", "Sky blue"] });

  const variants = await readVariants(dependencies, ada, id);
  expect(variants.map(({ name, sku }) => [name, sku])).toEqual([
    ["S, Red", "TEE"],
    ["S, Sky blue", "TEE-S-SKY-BLUE"],
    ["M, Red", "TEE-M-RED"],
    ["M, Sky blue", "TEE-M-SKY-BLUE"],
  ]);
  expect(variants[0]!.id).toBe(original!.id);
  for (const variant of variants) {
    expect(variant).toMatchObject({ price: 20_00, compareAtPrice: 25_00, isOnSale: true });
  }
});

/** Creates a T-shirt in these Options and returns its id. */
async function addShirtIn(
  dependencies: Dependencies,
  actor: StaffMember,
  options: Record<string, string[]>,
) {
  const id = await addShirt(dependencies, actor);
  await setOptions(dependencies, actor, id, options);
  return id;
}

/** The id of the Variant with this name, such as "M, Red". */
async function findVariant(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  name: string,
) {
  const variants = await readVariants(dependencies, actor, productId);
  return variants.find((variant) => variant.name === name)!.id;
}

/** The SKUs of a Product's Variants by their name, in order. */
const readSkus = async (dependencies: Dependencies, actor: StaffMember, id: string) =>
  (await readVariants(dependencies, actor, id)).map(({ name, sku }) => `${name}: ${sku}`);

test("values can be added, renamed and reordered, and every Variant stays", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"], Color: ["Red", "Blue"] });
  const before = await readVariants(dependencies, ada, id);
  const idsBefore = Object.fromEntries(before.map(({ id, name }) => [name, id]));
  const { options: from } = (await getProduct(dependencies, ada, id))!;
  const [size, color] = [from[0]!, from[1]!];
  const [small, medium] = [size.values[0]!, size.values[1]!];

  await changeOptions(dependencies, ada, id, {
    from,
    to: [
      { ...color, name: "Colour" },
      { ...size, values: [medium, { ...small, name: " Small " }, { name: "L" }] },
    ],
  });

  const after = await readVariants(dependencies, ada, id);
  expect(after.map(({ name }) => name)).toEqual([
    "Red, M",
    "Red, Small",
    "Red, L",
    "Blue, M",
    "Blue, Small",
    "Blue, L",
  ]);
  const idsAfter = Object.fromEntries(after.map(({ id, name }) => [name, id]));
  expect(idsAfter).toMatchObject({
    "Red, M": idsBefore["M, Red"],
    "Red, Small": idsBefore["S, Red"],
    "Blue, M": idsBefore["M, Blue"],
    "Blue, Small": idsBefore["S, Blue"],
  });
  expect((await getProduct(dependencies, ada, id))!.options).toMatchObject([
    { id: color.id, name: "Colour", values: [{ name: "Red" }, { name: "Blue" }] },
    { id: size.id, name: "Size", values: [{ name: "M" }, { name: "Small" }, { name: "L" }] },
  ]);
});

test("an Option can be added to a Product that has some, and removed again", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"] });

  await setOptions(dependencies, ada, id, { Size: ["S", "M"], Color: ["Red", "Blue"] });
  expect(await readSkus(dependencies, ada, id)).toEqual([
    "S, Red: TEE",
    "S, Blue: TEE-S-BLUE",
    "M, Red: TEE-M",
    "M, Blue: TEE-M-BLUE",
  ]);

  await setOptions(dependencies, ada, id, { Size: ["S", "M"] });
  expect(await readSkus(dependencies, ada, id)).toEqual(["S: TEE", "M: TEE-M"]);

  // Back to coming in one form, as it was created.
  await setOptions(dependencies, ada, id, {});
  expect(await getProduct(dependencies, ada, id)).toMatchObject({
    options: [],
    variants: [{ name: "", sku: "TEE", price: 20_00, compareAtPrice: 25_00, isOnSale: true }],
  });
});

test("removing a value removes the Variants that have it, and frees their SKUs", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"], Color: ["Red", "Blue"] });

  await setOptions(dependencies, ada, id, { Size: ["M"], Color: ["Red", "Blue"] });
  expect(await readSkus(dependencies, ada, id)).toEqual([
    "M, Red: TEE-M-RED",
    "M, Blue: TEE-M-BLUE",
  ]);

  // The SKU of the first Variant ends in its own values, which the others do not have.
  await setOptions(dependencies, ada, id, { Size: ["M", "S"], Color: ["Red", "Blue"] });
  expect(await readSkus(dependencies, ada, id)).toEqual([
    "M, Red: TEE-M-RED",
    "M, Blue: TEE-M-BLUE",
    "S, Red: TEE-S-RED",
    "S, Blue: TEE-S-BLUE",
  ]);
});

test("Options that make no sense are refused, with the limits stated", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"] });
  const before = await getProduct(dependencies, ada, id);
  const log = await listActivity(dependencies, ada);
  const numbers = (count: number) => Array.from({ length: count }, (_, index) => `${index + 1}`);

  for (const [options, problem] of [
    [{ A: ["1"], B: ["1"], C: ["1"], D: ["1"] }, "A Product can have at most 3 Options."],
    [
      { Size: numbers(10), Color: numbers(11) },
      "These Options make 110 combinations, but a Product can have at most 100.",
    ],
    [{ Size: [] }, "Size needs at least one value."],
    [{ " ": ["S"] }, "Enter a name for every Option."],
    [{ Size: ["S", " "] }, "Enter a name for every value, or remove it."],
    [{ Size: ["S", " s"] }, 'Size has the value "s" twice.'],
    [{ Size: ["S"], " size": ["M"] }, 'There are two Options called "size".'],
    [{ ["x".repeat(41)]: ["S"] }, "Use at most 40 characters for the name of an Option."],
    [{ Size: ["x".repeat(41)] }, "Use at most 40 characters for a value."],
  ] as const) {
    await expect(
      setOptions(dependencies, ada, id, options as Record<string, string[]>),
    ).rejects.toThrow(problem);
  }

  expect(await getProduct(dependencies, ada, id)).toEqual(before);
  expect(await listActivity(dependencies, ada)).toEqual(log);
  await setOptions(dependencies, ada, id, { Size: numbers(10), Color: numbers(10) });
  expect(await readVariants(dependencies, ada, id)).toHaveLength(100);
});

test("Options that someone else has changed in the meantime are left alone", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S"] });
  const { options: from } = (await getProduct(dependencies, ada, id))!;
  const add = (name: string) =>
    changeOptions(dependencies, ada, id, {
      from,
      to: [{ ...from[0]!, values: [...from[0]!.values, { name }] }],
    });

  const outcomes = await Promise.allSettled([add("M"), add("L")]);

  const refusals = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
  expect(refusals).toEqual([expect.any(RefusedError)]);
  expect(refusals[0].message).toBe(
    "The Options have changed since you opened this page. Reload it and try again.",
  );
  expect(await readVariants(dependencies, ada, id)).toHaveLength(2);
  // Neither can anyone make use of what belongs to another Option or Product.
  const [current] = (await getProduct(dependencies, ada, id))!.options;
  for (const to of [
    [{ id: "made-up", name: "Size", values: [{ name: "S" }] }],
    [{ ...current!, values: [{ id: "made-up", name: "S" }] }],
    [{ ...current!, values: [current!.values[0]!, { ...current!.values[0]!, name: "XL" }] }],
  ]) {
    await expect(changeOptions(dependencies, ada, id, { from: [current!], to })).rejects.toThrow(
      RefusedError,
    );
  }
  await expect(changeOptions(dependencies, ada, "made-up", { from: [], to: [] })).rejects.toThrow(
    "This Product no longer exists.",
  );
});

const readLog = async (dependencies: Dependencies, owner: StaffMember) =>
  (await listActivity(dependencies, owner)).entries.map(({ description }) => description);

test("changes to Options are recorded, and nothing if they stay the same", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirt(dependencies, ada);
  const { length: earlier } = await readLog(dependencies, ada);
  await setOptions(dependencies, ada, id, { Fit: ["Slim"], Size: ["S", "M", "L"] });
  const { options: from } = (await getProduct(dependencies, ada, id))!;
  const size = from[1]!;
  const [small, medium, large] = [size.values[0]!, size.values[1]!, size.values[2]!];

  await changeOptions(dependencies, ada, id, { from, to: from });
  await changeOptions(dependencies, ada, id, {
    from,
    to: [
      { ...size, name: "Sizes", values: [large, { ...small, name: "Small" }, { name: "XL" }] },
      { name: "Color", values: [{ name: "Red" }] },
    ],
  });
  const { options: renamed } = (await getProduct(dependencies, ada, id))!;
  await changeOptions(dependencies, ada, id, { from: renamed, to: renamed.toReversed() });

  expect(medium.name).toBe("M");
  expect((await readLog(dependencies, ada)).slice(0, -earlier).toReversed()).toEqual([
    "Added the Option Fit to T-shirt, with Slim",
    "Added the Option Size to T-shirt, with S, M, and L",
    "Removed the Option Fit from T-shirt",
    "Renamed the Option Size of T-shirt to Sizes",
    "Removed M from the Option Sizes of T-shirt",
    "Renamed S to Small in the Option Sizes of T-shirt",
    "Added XL to the Option Sizes of T-shirt",
    "Reordered the values of the Option Sizes of T-shirt",
    "Added the Option Color to T-shirt, with Red",
    // Its SKU and prices are gone.
    "Removed the Variant T-shirt, Slim, M",
    "Reordered the Options of T-shirt",
  ]);
});

test("a Variant gets a SKU and prices of its own, which are recorded", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"], Color: ["Blue"] });
  const medium = await findVariant(dependencies, ada, id, "M, Blue");

  await changeVariant(dependencies, ada, id, medium, {
    sku: " TEE-MB ",
    price: "22.50",
    compareAtPrice: "",
  });
  await changeVariant(dependencies, ada, id, medium, { price: "22.5" });

  expect(await readVariants(dependencies, ada, id)).toMatchObject([
    { name: "S, Blue", sku: "TEE", price: 20_00, compareAtPrice: 25_00 },
    { name: "M, Blue", sku: "TEE-MB", price: 22_50, compareAtPrice: null },
  ]);
  expect((await readLog(dependencies, ada)).slice(0, 4)).toEqual([
    'Removed the "compare at" price of T-shirt, M, Blue, which was $25.00',
    "Changed the price of T-shirt, M, Blue from $20.00 to $22.50",
    "Changed the SKU of T-shirt, M, Blue from TEE-M-BLUE to TEE-MB",
    "Added the Option Color to T-shirt, with Blue",
  ]);
  for (const [changes, problem] of [
    [{ sku: "tee" }, "Another Product or Variant already has this SKU."],
    [{ sku: "" }, "Enter a SKU."],
    [{ price: "1,5" }, "Enter a price of 0 or more"],
    [{ compareAtPrice: "22.50" }, 'The "compare at" price must be higher than the price.'],
  ] as const) {
    await expect(changeVariant(dependencies, ada, id, medium, changes)).rejects.toThrow(problem);
  }
  await expect(changeVariant(dependencies, ada, id, "made-up", {})).rejects.toThrow(
    "This Variant no longer exists.",
  );
});

test("a Product with Options has no SKU or price of its own to change", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"] });
  const before = await readVariants(dependencies, ada, id);

  // Someone may still have the page open from before it had Options.
  await expect(changeProduct(dependencies, ada, id, { price: "5" })).rejects.toThrow(
    "This Product now has Options, so each of its Variants has its own SKU and price.",
  );
  await changeProduct(dependencies, ada, id, { name: "Shirt" });

  expect(await readVariants(dependencies, ada, id)).toEqual(before);
  expect((await readLog(dependencies, ada))[0]).toBe("Renamed the Product T-shirt to Shirt");
});

test("several Variants get the same price at once, or none if that is refused", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M", "L"] });
  const find = (name: string) => findVariant(dependencies, ada, id, name);
  const [small, medium, large] = [await find("S"), await find("M"), await find("L")];
  const readPrices = async () =>
    (await readVariants(dependencies, ada, id)).map(({ price, compareAtPrice }) => [
      price,
      compareAtPrice,
    ]);

  await setVariantPrices(dependencies, ada, id, [medium, large, medium], { price: "24" });
  expect(await readPrices()).toEqual([
    [20_00, 25_00],
    [24_00, 25_00],
    [24_00, 25_00],
  ]);
  expect((await readLog(dependencies, ada)).slice(0, 2)).toEqual([
    "Changed the price of T-shirt, L from $20.00 to $24.00",
    "Changed the price of T-shirt, M from $20.00 to $24.00",
  ]);

  const set = (ids: string[], prices: Parameters<typeof setVariantPrices>[4]) =>
    setVariantPrices(dependencies, ada, id, ids, prices);
  await expect(set([small, medium], { compareAtPrice: "22" })).rejects.toThrow(
    'The "compare at" price of M must be higher than the price.',
  );
  await expect(set([], { price: "1" })).rejects.toThrow("Select at least one Variant.");
  await expect(set([small, "made-up"], { price: "1" })).rejects.toThrow(
    "One of these Variants no longer exists, so nothing was changed.",
  );
  expect((await readPrices())[0]).toEqual([20_00, 25_00]);

  await set([small, medium], { compareAtPrice: "" });
  expect(await readPrices()).toEqual([
    [20_00, null],
    [24_00, null],
    [24_00, 25_00],
  ]);
});

test("a Variant that was never ordered can be removed, and added again", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"], Color: ["Red", "Blue"] });
  const mediumBlue = await findVariant(dependencies, ada, id, "M, Blue");
  const { valueIds } = (await readVariants(dependencies, ada, id)).find(
    (variant) => variant.id === mediumBlue,
  )!;

  await removeVariant(dependencies, ada, id, mediumBlue);

  const names = async () => (await readVariants(dependencies, ada, id)).map(({ name }) => name);
  expect(await names()).toEqual(["S, Red", "S, Blue", "M, Red"]);
  expect((await readLog(dependencies, ada))[0]).toBe("Removed the Variant T-shirt, M, Blue");
  await expect(removeVariant(dependencies, ada, id, mediumBlue)).rejects.toThrow(
    "This Variant no longer exists.",
  );

  // It stays away when other values are added, which come in every combination.
  await setOptions(dependencies, ada, id, { Size: ["S", "M", "L"], Color: ["Red", "Blue"] });
  expect(await names()).toEqual(["S, Red", "S, Blue", "M, Red", "L, Red", "L, Blue"]);
  await setOptions(dependencies, ada, id, {
    Size: ["S", "M"],
    Color: ["Red", "Blue"],
    Fit: ["Slim", "Wide"],
  });
  expect(await names()).toEqual([
    "S, Red, Slim",
    "S, Red, Wide",
    "S, Blue, Slim",
    "S, Blue, Wide",
    "M, Red, Slim",
    "M, Red, Wide",
  ]);
  await setOptions(dependencies, ada, id, { Size: ["S", "M"], Color: ["Red", "Blue"] });

  await addVariant(dependencies, ada, id, valueIds);
  expect(await readSkus(dependencies, ada, id)).toEqual([
    "S, Red: TEE",
    "S, Blue: TEE-S-BLUE",
    "M, Red: TEE-M-RED",
    "M, Blue: TEE-M-BLUE",
  ]);
  expect((await readLog(dependencies, ada))[0]).toBe("Added the Variant T-shirt, M, Blue");
  await expect(addVariant(dependencies, ada, id, valueIds)).rejects.toThrow(
    "There is already a Variant for this combination.",
  );
  await expect(addVariant(dependencies, ada, id, ["made-up"])).rejects.toThrow(
    "This combination no longer exists.",
  );
});

test("a Variant that has been ordered cannot be removed, but can be taken off sale", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"], Color: ["Red", "Blue"] });
  const ordered = await findVariant(dependencies, ada, id, "M, Blue");
  await orderVariant(dependencies, ada, ordered);
  const before = await getProduct(dependencies, ada, id);
  const log = await listActivity(dependencies, ada);
  const refusal =
    "M, Blue has been ordered, so it cannot be removed. You can take it off sale instead.";

  await expect(removeVariant(dependencies, ada, id, ordered)).rejects.toThrow(RefusedError);
  await expect(removeVariant(dependencies, ada, id, ordered)).rejects.toThrow(refusal);
  await expect(
    setOptions(dependencies, ada, id, { Size: ["S"], Color: ["Red", "Blue"] }),
  ).rejects.toThrow(refusal);
  await expect(deleteProduct(dependencies, ada, id)).rejects.toThrow("has been ordered");
  expect(await getProduct(dependencies, ada, id)).toEqual(before);
  expect(await listActivity(dependencies, ada)).toEqual(log);
  expect(before).toMatchObject({ isOrdered: true });

  await setVariantOnSale(dependencies, ada, id, ordered, false);
  await setVariantOnSale(dependencies, ada, id, ordered, false);
  const readOnSale = async () =>
    (await readVariants(dependencies, ada, id)).map(({ isOnSale }) => isOnSale);
  expect(await readOnSale()).toEqual([true, true, true, false]);
  // What a new Option makes of it is off sale too, but another size is not.
  await setOptions(dependencies, ada, id, {
    Size: ["S", "M", "L"],
    Color: ["Blue", "Red"],
    Fit: ["Slim", "Wide"],
  });
  const offSale = (await readVariants(dependencies, ada, id)).filter(({ isOnSale }) => !isOnSale);
  expect(offSale.map(({ name }) => name)).toEqual(["M, Blue, Slim", "M, Blue, Wide"]);
  await setVariantOnSale(dependencies, ada, id, ordered, true);
  const readSaleLog = async () =>
    (await readLog(dependencies, ada)).filter((entry) => entry.includes("sale"));
  expect(await readSaleLog()).toEqual([
    "Put T-shirt, M, Blue, Slim on sale",
    "Took T-shirt, M, Blue off sale",
  ]);
});

test("when an Option goes, the Variant that has been ordered is the one that stays", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"] });
  const medium = await findVariant(dependencies, ada, id, "M");
  await orderVariant(dependencies, ada, medium);

  await setVariantOnSale(dependencies, ada, id, medium, false);
  // A Product without Options says nothing of Variants, so nobody could put it on sale again.
  await expect(setOptions(dependencies, ada, id, {})).rejects.toThrow(
    "Put M on sale before you remove the last Option.",
  );
  await setVariantOnSale(dependencies, ada, id, medium, true);
  await setOptions(dependencies, ada, id, {});
  expect(await readVariants(dependencies, ada, id)).toMatchObject([{ id: medium, sku: "TEE-M" }]);

  await setOptions(dependencies, ada, id, { Size: ["M", "S"] });
  await orderVariant(dependencies, ada, await findVariant(dependencies, ada, id, "S"));
  await expect(setOptions(dependencies, ada, id, {})).rejects.toThrow(
    "S has been ordered, so it cannot be removed.",
  );
});

test("a Product always keeps at least one Variant", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const simple = await addShirt(dependencies, ada);
  const [only] = await readVariants(dependencies, ada, simple);
  await expect(removeVariant(dependencies, ada, simple, only!.id)).rejects.toThrow(RefusedError);

  await setOptions(dependencies, ada, simple, { Size: ["S", "M"], Color: ["Red", "Blue"] });
  const find = (name: string) => findVariant(dependencies, ada, simple, name);
  await removeVariant(dependencies, ada, simple, await find("S, Blue"));
  await removeVariant(dependencies, ada, simple, await find("M, Red"));
  const refusal = "A Product always keeps at least one Variant.";
  // What would be left, M in red, was removed.
  await expect(
    setOptions(dependencies, ada, simple, { Size: ["M"], Color: ["Red"] }),
  ).rejects.toThrow(refusal);

  // Two people remove the last two at the same moment.
  const outcomes = await Promise.allSettled(
    [await find("S, Red"), await find("M, Blue")].map((variant) =>
      removeVariant(dependencies, ada, simple, variant),
    ),
  );
  const refusals = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason.message] : [],
  );
  expect(refusals).toEqual([refusal]);
  expect(await readVariants(dependencies, ada, simple)).toHaveLength(1);
});

test("a Variant that is ordered just as it is removed stays or is gone", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const sizes = Array.from({ length: 11 }, (_, index) => `Size ${index}`);
  const id = await addShirtIn(dependencies, ada, { Size: sizes });

  // Several rounds, because one could go well by luck.
  for (const name of sizes.slice(1)) {
    const variant = await findVariant(dependencies, ada, id, name);
    const place = await prepareOrder(dependencies, ada, variant);
    const [ordering, removing] = await Promise.allSettled([
      place(),
      removeVariant(dependencies, ada, id, variant),
    ]);

    const isKept = (await readVariants(dependencies, ada, id)).some(({ id }) => id === variant);
    expect(ordering.status).toBe(isKept ? "fulfilled" : "rejected");
    expect(removing.status).toBe(isKept ? "rejected" : "fulfilled");
    if (removing.status === "rejected") expect(removing.reason).toBeInstanceOf(RefusedError);
  }
});

test("made-up SKUs stay within the limit and clear of those of other Products", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const long = "X".repeat(60);
  const id = await addShirt(dependencies, ada, { sku: long });
  const categoryId = (await getProduct(dependencies, ada, id))!.categoryId;
  const other = await createProduct(dependencies, ada, {
    name: "Mug",
    description: "",
    categoryId,
    sku: "MUG",
    price: "5",
    compareAtPrice: "",
  });
  await createProduct(dependencies, ada, {
    name: "Large mug",
    description: "",
    categoryId,
    sku: "mug-l",
    price: "5",
    compareAtPrice: "",
  });

  await setOptions(dependencies, ada, id, { Size: ["S", "M", "L"] });
  await setOptions(dependencies, ada, other, { Size: ["S", "L", "★", "1/2 l"] });

  expect(await readSkus(dependencies, ada, id)).toEqual([
    `S: ${long}`,
    `M: ${"X".repeat(58)}-2`,
    `L: ${"X".repeat(58)}-3`,
  ]);
  expect(await readSkus(dependencies, ada, other)).toEqual([
    "S: MUG",
    "L: MUG-L-2",
    "★: MUG-2",
    "1/2 l: MUG-1-2-L",
  ]);
});

test("Support sees the Variants but cannot change them", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"] });
  const before = (await getProduct(dependencies, support, id))!;
  const { options, variants } = before;
  const variant = variants[1]!;

  for (const attempt of [
    () => changeOptions(dependencies, support, id, { from: options, to: [] }),
    () => changeVariant(dependencies, support, id, variant.id, { price: "1" }),
    () => setVariantPrices(dependencies, support, id, [variant.id], { price: "1" }),
    () => setVariantOnSale(dependencies, support, id, variant.id, false),
    () => removeVariant(dependencies, support, id, variant.id),
    () => addVariant(dependencies, support, id, variant.valueIds),
  ]) {
    await expect(attempt()).rejects.toThrow(NotAllowedError);
  }

  expect(variants.map(({ name }) => name)).toEqual(["S", "M"]);
  expect(await getProduct(dependencies, support, id)).toEqual(before);
});

test("what replaces an Option takes after the Variants that stay", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S"], Color: ["Red", "Blue"] });
  const [red, blue] = await readVariants(dependencies, ada, id);
  await setVariantOnSale(dependencies, ada, id, red!.id, false);
  await changeVariant(dependencies, ada, id, blue!.id, { price: "99", compareAtPrice: "" });
  await orderVariant(dependencies, ada, blue!.id);

  await setOptions(dependencies, ada, id, { Size: ["S"], Fit: ["Slim", "Wide"] });

  expect(await readVariants(dependencies, ada, id)).toMatchObject([
    { id: blue!.id, name: "S, Slim", price: 99_00, compareAtPrice: null, isOnSale: true },
    { name: "S, Wide", price: 99_00, compareAtPrice: null, isOnSale: true },
  ]);
});

test("made-up SKUs do not repeat what a value used to be called", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"] });
  const { options: from } = (await getProduct(dependencies, ada, id))!;
  const [small, medium] = [from[0]!.values[0]!, from[0]!.values[1]!];

  await changeOptions(dependencies, ada, id, {
    from,
    to: [{ ...from[0]!, values: [{ ...medium, name: "Medium" }, small] }],
  });
  await setOptions(dependencies, ada, id, { Size: ["Medium", "S", "L"] });

  expect(await readSkus(dependencies, ada, id)).toEqual(["Medium: TEE-M", "S: TEE", "L: TEE-L"]);
});

test("a Product can be opened while someone changes its Options", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const id = await addShirtIn(dependencies, ada, { Size: ["S", "M"] });
  let isChanging = true;

  async function keepOpening() {
    while (isChanging) {
      const { options, variants } = (await getProduct(dependencies, ada, id))!;
      expect(variants).toHaveLength(options[0]!.values.length);
    }
  }
  async function keepChanging() {
    try {
      for (let round = 0; round < 40; round++) {
        await setOptions(dependencies, ada, id, { Size: round % 2 ? ["S", "M"] : ["S", "L"] });
      }
    } finally {
      isChanging = false;
    }
  }

  await Promise.all([keepOpening(), keepOpening(), keepOpening(), keepChanging()]);
});
