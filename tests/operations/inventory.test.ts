import { expect } from "vitest";
import { listActivity } from "@/operations/activity";
import type { Dependencies } from "@/operations/dependencies";
import {
  changeThreshold,
  getProductStock,
  getStock,
  listMovements,
  listStock,
  recordMovement,
  type MovementInput,
} from "@/operations/inventory";
import { NotAllowedError } from "@/operations/permissions";
import { RefusedError } from "@/operations/refused-error";
import { addProductImage } from "@/operations/product-images";
import {
  activateProduct,
  changeProduct,
  createProduct,
  deleteProduct,
  getProduct,
} from "@/operations/products";
import type { StaffMember } from "@/operations/staff-member";
import { changeStoreSettings } from "@/operations/store-settings";
import { changeVariant, removeVariant } from "@/operations/variants";
import { stockMovement } from "@/server/db/schema";
import { png } from "../support/images";
import { test } from "../support/operations";
import { addCategory, addProduct, join, setOptions, setUpFernway } from "../support/store";

test("a Manager records a restock, and sees it in the list of all stock", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const categoryId = await addCategory(dependencies, manager, "Furniture");
  const productId = await addProduct(dependencies, manager, { name: "Oak table", categoryId });
  const [table] = (await listStock(dependencies, manager)).rows;
  expect(table).toMatchObject({ productId, name: "Oak table", stock: 0 });

  await recordMovement(dependencies, manager, table!.id, { kind: "restock", quantity: "12" });

  expect((await listStock(dependencies, manager)).rows).toMatchObject([{ stock: 12 }]);
});

/** Adds an oak table with this much stock. Returns the ids of the Product and its one Variant. */
async function addTable(dependencies: Dependencies, actor: StaffMember, stock = 0) {
  const categoryId = await addCategory(dependencies, actor, "Furniture");
  const productId = await addProduct(dependencies, actor, { name: "Oak table", categoryId });
  const { rows } = await listStock(dependencies, actor);
  const { id } = rows.find((row) => row.productId === productId)!;
  if (stock > 0) {
    await recordMovement(dependencies, actor, id, { kind: "restock", quantity: String(stock) });
  }
  return { productId, id };
}

/** How many there are of the Variant. */
const readStock = async (dependencies: Dependencies, actor: StaffMember, id: string) =>
  (await getStock(dependencies, actor, id))?.stock;

test("damage takes from the stock, and a correction goes either way", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada, 10);
  const record = (input: MovementInput) => recordMovement(dependencies, ada, id, input);

  await record({ kind: "damage", quantity: "3" });
  expect(await readStock(dependencies, ada, id)).toBe(7);
  await record({ kind: "correction", quantity: "-2" });
  expect(await readStock(dependencies, ada, id)).toBe(5);
  await record({ kind: "correction", quantity: " +4 " });
  expect(await readStock(dependencies, ada, id)).toBe(9);
});

test("a movement that is not filled in properly is refused", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada, 10);

  for (const quantity of ["", "0", "-1", "1.5", "1,000", "1000001", "many"]) {
    for (const kind of ["restock", "damage"] as const) {
      await expect(recordMovement(dependencies, ada, id, { kind, quantity })).rejects.toThrow(
        "Enter a quantity that is a whole number from 1 to 1000000.",
      );
    }
  }
  for (const quantity of ["", "0", "-0", "1.5", "--1", "-1000001"]) {
    await expect(
      recordMovement(dependencies, ada, id, { kind: "correction", quantity }),
    ).rejects.toThrow("Enter the difference as a whole number, such as 3 or -2.");
  }
  expect(await readStock(dependencies, ada, id)).toBe(10);
});

test("stock never falls below zero", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada, 3);

  for (const input of [
    { kind: "damage", quantity: "4" },
    { kind: "correction", quantity: "-4" },
  ] as const) {
    const attempt = () => recordMovement(dependencies, ada, id, input);
    await expect(attempt()).rejects.toThrow(RefusedError);
    await expect(attempt()).rejects.toThrow(
      "Oak table has a stock of 3, and it cannot fall below zero.",
    );
  }
  expect(await readStock(dependencies, ada, id)).toBe(3);

  await recordMovement(dependencies, ada, id, { kind: "damage", quantity: "3" });
  expect(await readStock(dependencies, ada, id)).toBe(0);
});

test("stock never falls below zero when it is taken at the same moment", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada, 3);

  const outcomes = await Promise.allSettled(
    Array.from({ length: 8 }, () =>
      recordMovement(dependencies, ada, id, { kind: "damage", quantity: "1" }),
    ),
  );

  const failures = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
  expect(failures).toEqual(Array.from({ length: 5 }, () => expect.any(RefusedError)));
  expect(await readStock(dependencies, ada, id)).toBe(0);
});

test("a Variant opens with every movement that led to its stock, the latest first", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const { id } = await addTable(dependencies, ada, 10);
  dependencies.clock.set(new Date("2026-03-11T15:30:00Z"));
  await recordMovement(dependencies, manager, id, { kind: "damage", quantity: "3" });
  await recordMovement(dependencies, manager, id, { kind: "correction", quantity: "1" });

  expect(await getStock(dependencies, manager, id)).toMatchObject({ name: "Oak table", stock: 8 });
  const { rows, total } = await listMovements(dependencies, manager, id);
  expect(total).toBe(3);
  const later = new Date("2026-03-11T15:30:00Z");
  expect(rows).toMatchObject([
    { reason: "correction", quantity: 1, stockAfter: 8, by: "Cleo Hart", at: later },
    { reason: "damage", quantity: -3, stockAfter: 7, by: "Cleo Hart", at: later },
    {
      reason: "restock",
      quantity: 10,
      stockAfter: 10,
      by: "Ada Park",
      at: new Date("2026-03-10T09:00:00Z"),
    },
  ]);

  // The stock after each one still counts those that are not shown.
  const damage = await listMovements(dependencies, manager, id, { reason: "damage" });
  expect(damage.rows).toMatchObject([{ quantity: -3, stockAfter: 7 }]);
  const oldestFirst = await listMovements(dependencies, manager, id, { direction: "asc" });
  expect(oldestFirst.rows.map(({ stockAfter }) => stockAfter)).toEqual([10, 7, 8]);
  expect(await getStock(dependencies, manager, "made-up")).toBeNull();
});

test("a long history comes in pages", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada);
  for (let count = 0; count < 27; count++) {
    await recordMovement(dependencies, ada, id, { kind: "restock", quantity: "1" });
  }

  const last = await listMovements(dependencies, ada, id, { page: 2 });

  expect(last).toMatchObject({ total: 27, page: 2, pageCount: 2 });
  expect(last.rows.map(({ stockAfter }) => stockAfter)).toEqual([2, 1]);
});

test("a counted total is recorded as a correction by the difference", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada, 10);
  const count = (from: number, counted: string) =>
    recordMovement(dependencies, ada, id, { kind: "stocktake", from, counted });

  await count(10, "7");
  await count(7, "9");
  // Nothing is off, so there is nothing to record.
  await count(9, "9");
  await count(9, "0");

  expect(await readStock(dependencies, ada, id)).toBe(0);
  expect((await listMovements(dependencies, ada, id)).rows).toMatchObject([
    { reason: "correction", quantity: -9 },
    { reason: "correction", quantity: 2 },
    { reason: "correction", quantity: -3 },
    { reason: "restock", quantity: 10 },
  ]);
  for (const counted of ["", "-1", "2.5", "1000001"]) {
    await expect(count(0, counted)).rejects.toThrow(
      "Enter a counted total that is a whole number from 0 to 1000000.",
    );
  }
});

test("a counted total is refused if the stock has changed since", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada, 10);
  await recordMovement(dependencies, ada, id, { kind: "damage", quantity: "1" });
  const attempt = () =>
    recordMovement(dependencies, ada, id, { kind: "stocktake", from: 10, counted: "10" });

  await expect(attempt()).rejects.toThrow(RefusedError);
  await expect(attempt()).rejects.toThrow(
    "The stock has changed from 10 to 9 since you opened this page. Reload it, check your count and try again.",
  );
  expect(await readStock(dependencies, ada, id)).toBe(9);
});

test("the Activity Log holds the movements that Staff Members record", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const { id } = await addTable(dependencies, ada);
  const before = (await listActivity(dependencies, ada)).entries.length;

  for (const input of [
    { kind: "restock", quantity: "1200" },
    { kind: "damage", quantity: "3" },
    { kind: "correction", quantity: "2" },
    { kind: "stocktake", from: 1199, counted: "1190" },
    { kind: "stocktake", from: 1190, counted: "1190" },
  ] as const) {
    await recordMovement(dependencies, manager, id, input);
  }

  const { entries } = await listActivity(dependencies, ada);
  expect(
    entries.slice(0, entries.length - before).map(({ by, description }) => `${by}: ${description}`),
  ).toEqual([
    "Cleo Hart: Corrected the stock of Oak table by -9",
    "Cleo Hart: Corrected the stock of Oak table by +2",
    "Cleo Hart: Recorded damage to 3 of Oak table",
    "Cleo Hart: Restocked Oak table with 1,200",
  ]);
});

test("Support can neither record movements nor see stock", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const { id, productId } = await addTable(dependencies, ada, 10);

  for (const attempt of [
    () => recordMovement(dependencies, support, id, { kind: "restock", quantity: "1" }),
    () => listStock(dependencies, support),
    () => getStock(dependencies, support, id),
    () => listMovements(dependencies, support, id),
    () => getProductStock(dependencies, support, productId),
    () => changeThreshold(dependencies, support, id, { lowStockThreshold: "1" }),
  ]) {
    await expect(attempt()).rejects.toThrow(NotAllowedError);
  }
  expect(await readStock(dependencies, ada, id)).toBe(10);
});

test("a Variant is Low Stock at its own threshold, or else at the Store's", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada, 6);
  const isLow = async () => (await getStock(dependencies, ada, id))!.isLow;
  const setOwn = (lowStockThreshold: string) =>
    changeThreshold(dependencies, ada, id, { lowStockThreshold });

  // The Store's is 5 to begin with.
  expect(await isLow()).toBe(false);
  await recordMovement(dependencies, ada, id, { kind: "damage", quantity: "1" });
  expect(await isLow()).toBe(true);
  await changeStoreSettings(dependencies, ada, { lowStockThreshold: "4" });
  expect(await isLow()).toBe(false);

  await setOwn("5");
  expect(await isLow()).toBe(true);
  await setOwn("0");
  await changeStoreSettings(dependencies, ada, { lowStockThreshold: "100" });
  expect(await isLow()).toBe(false);
  expect(await getStock(dependencies, ada, id)).toMatchObject({
    lowStockThreshold: 0,
    storeThreshold: 100,
  });
  await setOwn(" ");
  expect(await getStock(dependencies, ada, id)).toMatchObject({
    lowStockThreshold: null,
    isLow: true,
  });
});

test("changing a threshold is recorded, and refused if it makes no sense", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada);
  const change = (input: { lowStockThreshold?: string }) =>
    changeThreshold(dependencies, ada, id, input);

  await change({ lowStockThreshold: "3" });
  await change({ lowStockThreshold: "8" });
  await change({ lowStockThreshold: "8" });
  await change({});
  await change({ lowStockThreshold: "" });

  const { entries } = await listActivity(dependencies, ada);
  expect(entries.slice(0, 4).map(({ description }) => description)).toEqual([
    "Removed the low-stock threshold of Oak table, which was 8",
    "Changed the low-stock threshold of Oak table from 3 to 8",
    "Set the low-stock threshold of Oak table to 3",
    "Created the Product Oak table",
  ]);
  for (const lowStockThreshold of ["-1", "2.5", "few", "1000001"]) {
    await expect(change({ lowStockThreshold })).rejects.toThrow(
      "Enter a low-stock threshold that is a whole number from 0 to 1000000.",
    );
  }
  await expect(
    changeThreshold(dependencies, ada, "made-up", { lowStockThreshold: "1" }),
  ).rejects.toThrow("This Variant no longer exists.");
});

/** Adds a T-shirt in S and M, and a rug. Returns the ids of the Products. */
async function fillStock(dependencies: Dependencies, actor: StaffMember) {
  const categoryId = await addCategory(dependencies, actor, "Everything");
  const create = (name: string, sku: string) =>
    createProduct(dependencies, actor, {
      name,
      sku,
      description: "",
      price: "10",
      compareAtPrice: "",
      categoryId,
    });
  const shirt = await create("T-shirt", "TEE");
  await setOptions(dependencies, actor, shirt, { Size: ["S", "M"], Color: ["Sky", "Red"] });
  const rug = await create("rug", "A-1");
  const { rows } = await listStock(dependencies, actor);
  for (const [name, quantity] of Object.entries({ rug: "7", "T-shirt, S, Red": "20" })) {
    const { id } = rows.find((row) => row.name === name)!;
    await recordMovement(dependencies, actor, id, { kind: "restock", quantity });
  }
  return { shirt, rug };
}

test("the list of stock can be sorted, searched and filtered to Low Stock", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { rug } = await fillStock(dependencies, ada);
  const find = async (view: Parameters<typeof listStock>[2]) =>
    (await listStock(dependencies, ada, view)).rows.map(({ name }) => name);

  const [ssky, sred, msky, mred] = ["S, Sky", "S, Red", "M, Sky", "M, Red"].map(
    (values) => `T-shirt, ${values}`,
  );
  // In the order of the Options, not of the alphabet.
  expect(await find({})).toEqual(["rug", ssky, sred, msky, mred]);
  expect(await find({ direction: "desc" })).toEqual([ssky, sred, msky, mred, "rug"]);
  expect(await find({ sort: "sku" })).toEqual(["rug", ssky, mred, msky, sred]);
  expect(await find({ sort: "stock", direction: "desc" })).toEqual([sred, "rug", ssky, msky, mred]);

  expect(await find({ search: "SHIRT, m" })).toEqual([msky, mred]);
  expect(await find({ search: "a-1" })).toEqual(["rug"]);
  expect(await find({ stock: "low" })).toEqual([ssky, msky, mred]);
  expect(await listStock(dependencies, ada, { stock: "low", search: "red" })).toMatchObject({
    total: 1,
    rows: [{ name: mred, isLow: true, stock: 0 }],
  });
  await activateProduct(dependencies, ada, rug);
  expect(await find({ status: "active" })).toEqual(["rug"]);
});

test("a Variant in the list shows its own image, or else the main one", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { shirt } = await fillStock(dependencies, ada);
  await addProductImage(dependencies, ada, shirt, png);
  await addProductImage(dependencies, ada, shirt, png);
  const { images, variants } = (await getProduct(dependencies, ada, shirt))!;
  await changeVariant(dependencies, ada, shirt, variants[1]!.id, { imageId: images[1]!.id });

  const { rows } = await listStock(dependencies, ada);

  const [main, other] = images.map(({ url }) => url);
  expect(rows.map(({ image }) => image)).toEqual([null, main, other, main, main]);
});

test("a Product tells the stock of each of its Variants", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { shirt } = await fillStock(dependencies, ada);
  const { variants } = (await getProduct(dependencies, ada, shirt))!;

  const stock = await getProductStock(dependencies, ada, shirt);

  expect(
    variants.map(({ id, name }) => ({ name, ...stock.find((found) => found.id === id) })),
  ).toMatchObject([
    { name: "S, Sky", stock: 0, isLow: true },
    { name: "S, Red", stock: 20, isLow: false },
    { name: "M, Sky", stock: 0, isLow: true },
    { name: "M, Red", stock: 0, isLow: true },
  ]);
});

test("a Product keeps its stock when it gets Options or another name", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { id, productId } = await addTable(dependencies, ada, 4);

  await setOptions(dependencies, ada, productId, { Size: ["Small", "Large"] });
  await changeProduct(dependencies, ada, productId, { name: "Elm table" });

  expect((await listStock(dependencies, ada)).rows).toMatchObject([
    { id, name: "Elm table, Small", stock: 4 },
    { name: "Elm table, Large", stock: 0 },
  ]);
  expect((await listMovements(dependencies, ada, id)).total).toBe(1);
});

test("what was never ordered can be deleted, and its history goes with it", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { shirt, rug } = await fillStock(dependencies, ada);
  const red = (await listStock(dependencies, ada, { search: "S, Red" })).rows[0]!;

  await removeVariant(dependencies, ada, shirt, red.id);
  await deleteProduct(dependencies, ada, rug);

  expect(await getStock(dependencies, ada, red.id)).toBeNull();
  expect((await listStock(dependencies, ada)).total).toBe(3);
  await expect(
    recordMovement(dependencies, ada, red.id, { kind: "restock", quantity: "1" }),
  ).rejects.toThrow("This Variant no longer exists.");
});

test("the Activity Log says how much stock went with what was removed", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const { shirt, rug } = await fillStock(dependencies, ada);
  const red = (await listStock(dependencies, ada, { search: "S, Red" })).rows[0]!;
  const blank = (await listStock(dependencies, ada, { search: "M, Red" })).rows[0]!;

  await removeVariant(dependencies, ada, shirt, blank.id);
  // Leaves only "S, Sky" and "M, Sky".
  await setOptions(dependencies, ada, shirt, { Size: ["S", "M"], Color: ["Sky"] });
  await deleteProduct(dependencies, ada, rug);

  expect(await getStock(dependencies, ada, red.id)).toBeNull();
  const { entries } = await listActivity(dependencies, ada);
  expect(entries.slice(0, 4).map(({ description }) => description)).toEqual([
    "Deleted the Product rug, with a stock of 7",
    "Removed the Variant T-shirt, S, Red, with a stock of 20",
    "Removed Red from the Option Color of T-shirt",
    "Removed the Variant T-shirt, M, Red",
  ]);
});

// The one test that goes past operations, because none of them offers this.
test("the database refuses to change or delete a movement", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const { id } = await addTable(dependencies, ada, 4);
  const { db } = dependencies;
  const refused = { cause: { message: "Stock Movements cannot be changed or deleted." } };

  await expect(db.update(stockMovement).set({ quantity: 5 })).rejects.toMatchObject(refused);
  await expect(db.delete(stockMovement)).rejects.toMatchObject(refused);

  expect(await readStock(dependencies, ada, id)).toBe(4);
});
