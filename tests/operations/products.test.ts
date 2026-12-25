import { expect } from "vitest";
import { listActivity } from "@/operations/activity";
import { deleteCategory } from "@/operations/categories";
import type { Dependencies } from "@/operations/dependencies";
import {
  activateProduct,
  archiveProducts,
  changeProduct,
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  type ProductInput,
} from "@/operations/products";
import { NotAllowedError } from "@/operations/permissions";
import { changeStoreSettings } from "@/operations/store-settings";
import { RefusedError } from "@/operations/refused-error";
import type { StaffMember } from "@/operations/staff-member";
import { changeVariant, setVariantPrices } from "@/operations/variants";
import { test } from "../support/operations";
import {
  addCategory,
  join,
  orderVariant,
  prepareOrder,
  setOptions,
  setUpFernway,
} from "../support/store";

/** What a Manager fills in for a Product, apart from its Category. */
const oakTable = {
  name: "Oak side table",
  description: "Solid oak.\nMade in Portugal.",
  sku: "OAK-1",
  price: "129.50",
  compareAtPrice: "",
};

test("a Manager creates a Product as a Draft, which is listed and recorded", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const categoryId = await addCategory(dependencies, manager, "Furniture");

  const id = await createProduct(dependencies, manager, {
    ...oakTable,
    name: "  Oak   side table ",
    categoryId,
  });

  expect(await listProducts(dependencies, manager)).toEqual({
    rows: [
      {
        id,
        name: "Oak side table",
        image: null,
        sku: "OAK-1",
        variantCount: 1,
        category: "Furniture",
        lowestPrice: 129_50,
        highestPrice: 129_50,
        status: "draft",
      },
    ],
    total: 1,
    page: 1,
    pageCount: 1,
  });
  expect((await listActivity(dependencies, ada)).entries[0]).toMatchObject({
    by: "Cleo Hart",
    description: "Created the Product Oak side table",
  });
});

test("a Product opens with everything that was filled in", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");

  const id = await createProduct(dependencies, ada, {
    ...oakTable,
    description: "  Solid oak.\r\nMade in Portugal. ",
    compareAtPrice: "149",
    categoryId,
  });

  expect(await getProduct(dependencies, ada, id)).toMatchObject({
    id,
    name: "Oak side table",
    description: "Solid oak.\nMade in Portugal.",
    categoryId,
    category: "Furniture",
    status: "draft",
    options: [],
    variants: [{ sku: "OAK-1", price: 129_50, compareAtPrice: 149_00 }],
    isOrdered: false,
  });
  expect(await getProduct(dependencies, ada, "made-up")).toBeNull();
});

test("a Product that is not filled in properly is refused", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const log = await listActivity(dependencies, ada);

  for (const [mistake, problem] of [
    [{ name: "  " }, "Enter a name."],
    [{ name: "x".repeat(121) }, "Use at most 120 characters for the name."],
    [{ description: "x".repeat(5001) }, "Use at most 5000 characters for the description."],
    [{ sku: " " }, "Enter a SKU."],
    [{ sku: "x".repeat(61) }, "Use at most 60 characters for the SKU."],
    [{ price: "" }, "Enter a price of 0 or more"],
    [{ price: "1,50" }, "Enter a price of 0 or more"],
    [{ compareAtPrice: "-1" }, "compare at"],
    [{ categoryId: "" }, "Choose a Category."],
  ] as const) {
    await expect(
      createProduct(dependencies, ada, { ...oakTable, categoryId, ...mistake }),
    ).rejects.toThrow(problem);
  }

  expect((await listProducts(dependencies, ada)).total).toBe(0);
  expect(await listActivity(dependencies, ada)).toEqual(log);
});

test('a "compare at" price must be higher than the price', async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const create = (compareAtPrice: string) =>
    createProduct(dependencies, ada, { ...oakTable, price: "20", compareAtPrice, categoryId });

  for (const compareAtPrice of ["19.99", "20.00", "0"]) {
    await expect(create(compareAtPrice)).rejects.toThrow(RefusedError);
    await expect(create(compareAtPrice)).rejects.toThrow(
      'The "compare at" price must be higher than the price.',
    );
  }
  await create("20.01");
});

test("a SKU can be used once, however it is capitalized", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const create = (sku: string) =>
    createProduct(dependencies, ada, { ...oakTable, sku, categoryId });
  await create("OAK-1");

  for (const sku of ["OAK-1", " oak-1 "]) {
    await expect(create(sku)).rejects.toThrow(RefusedError);
    await expect(create(sku)).rejects.toThrow("Another Product already has this SKU.");
  }
  const outcomes = await Promise.allSettled(["OAK-2", "oak-2", "Oak-2"].map(create));

  const failures = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
  expect(failures).toEqual([expect.any(RefusedError), expect.any(RefusedError)]);
  expect((await listProducts(dependencies, ada)).total).toBe(2);
});

test("a Product cannot be put into a Category that is gone", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  await deleteCategory(dependencies, ada, categoryId);
  const attempt = () => createProduct(dependencies, ada, { ...oakTable, categoryId });

  await expect(attempt()).rejects.toThrow(RefusedError);
  await expect(attempt()).rejects.toThrow("This Category no longer exists. Choose another.");
});

/** Creates a Product for each name, with these differences from the oak table. */
async function fillProducts(
  dependencies: Dependencies,
  actor: StaffMember,
  products: Record<string, Partial<ProductInput> & { categoryId: string }>,
) {
  const ids: Record<string, string> = {};
  for (const [name, values] of Object.entries(products)) {
    ids[name] = await createProduct(dependencies, actor, {
      ...oakTable,
      name,
      sku: name,
      ...values,
    });
  }
  return ids;
}

/** For reading the names of the Products that a view of the list shows. */
const finder =
  (dependencies: Dependencies, actor: StaffMember) =>
  async (view?: Parameters<typeof listProducts>[2]) =>
    (await listProducts(dependencies, actor, view)).rows.map(({ name }) => name);

test("Products can be searched by part of their name or SKU", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  await fillProducts(dependencies, ada, {
    "Oak table": { sku: "TB-100", categoryId },
    "Table lamp": { sku: "LM-7", categoryId },
    "Wool rug": { sku: "RUG-100", categoryId },
  });
  const found = finder(dependencies, ada);

  expect(await found({ search: "TABLE" })).toEqual(["Oak table", "Table lamp"]);
  expect(await found({ search: "-100" })).toEqual(["Oak table", "Wool rug"]);
  expect(await found({ search: " lm-7 " })).toEqual(["Table lamp"]);
  expect(await found({ search: "sofa" })).toEqual([]);
});

test("Products can be narrowed to a Category", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const furniture = await addCategory(dependencies, ada, "Furniture");
  const rugs = await addCategory(dependencies, ada, "Rugs");
  await fillProducts(dependencies, ada, {
    "Oak table": { categoryId: furniture },
    "Jute rug": { categoryId: rugs },
    "Wool rug": { categoryId: rugs },
  });
  const found = finder(dependencies, ada);

  expect(await found({ category: rugs })).toEqual(["Jute rug", "Wool rug"]);
  expect(await found({ category: rugs, search: "wool" })).toEqual(["Wool rug"]);
  expect(await found({ category: furniture, search: "wool" })).toEqual([]);
});

test("Products are sorted by name, SKU or price, either way", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  await fillProducts(dependencies, ada, {
    bench: { sku: "c", price: "9", categoryId },
    Armchair: { sku: "B", price: "100", categoryId },
    Chest: { sku: "a", price: "9", categoryId },
  });
  const found = finder(dependencies, ada);

  expect(await found()).toEqual(["Armchair", "bench", "Chest"]);
  expect(await found({ direction: "desc" })).toEqual(["Chest", "bench", "Armchair"]);
  expect(await found({ sort: "sku" })).toEqual(["Chest", "Armchair", "bench"]);
  // Those with the same price are in order of name.
  expect(await found({ sort: "price" })).toEqual(["bench", "Chest", "Armchair"]);
  expect(await found({ sort: "price", direction: "desc" })).toEqual(["Armchair", "bench", "Chest"]);
});

test("Products with the same name each have a place in the list, 25 at a time", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const skus = Array.from({ length: 30 }, (_, index) => `OAK-${index + 1}`);
  for (const sku of skus) {
    await createProduct(dependencies, ada, { ...oakTable, sku, categoryId });
  }

  const first = await listProducts(dependencies, ada);
  const second = await listProducts(dependencies, ada, { page: 2 });

  expect([first.rows.length, second.rows.length]).toEqual([25, 5]);
  const listed = [...first.rows, ...second.rows].map(({ sku }) => sku);
  expect(listed.toSorted()).toEqual(skus.toSorted());
});

test("a Product with Options is listed once, with the range of its prices", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const ids = await fillProducts(dependencies, ada, {
    Chair: { sku: "CH", price: "50", categoryId },
    Rug: { sku: "RUG", price: "40", categoryId },
    Table: { sku: "TB", price: "45", categoryId },
  });
  await setOptions(dependencies, ada, ids.Rug!, { Size: ["S", "M", "L"] });
  const [, medium, large] = (await getProduct(dependencies, ada, ids.Rug!))!.variants;
  await setVariantPrices(dependencies, ada, ids.Rug!, [large!.id], { price: "90" });
  await changeVariant(dependencies, ada, ids.Rug!, medium!.id, { sku: "A-RUG" });

  const { rows, total } = await listProducts(dependencies, ada);
  expect(total).toBe(3);
  expect(rows[1]).toMatchObject({
    name: "Rug",
    // The first of its SKUs.
    sku: "A-RUG",
    variantCount: 3,
    lowestPrice: 40_00,
    highestPrice: 90_00,
  });
  const found = finder(dependencies, ada);
  expect(await found({ search: "rug-l" })).toEqual(["Rug"]);
  expect(await found({ sort: "sku" })).toEqual(["Rug", "Chair", "Table"]);
  // The cheapest Product first has the cheapest Variant, and the most expensive first the dearest.
  expect(await found({ sort: "price" })).toEqual(["Rug", "Table", "Chair"]);
  expect(await found({ sort: "price", direction: "desc" })).toEqual(["Rug", "Chair", "Table"]);
});

const readLog = async (dependencies: Dependencies, owner: StaffMember) =>
  (await listActivity(dependencies, owner)).entries.map(({ description }) => description);

test("a Product is made Active, archived, and made Active again", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const id = await createProduct(dependencies, ada, { ...oakTable, categoryId });
  const readStatus = async () => (await getProduct(dependencies, ada, id))?.status;

  await activateProduct(dependencies, ada, id);
  expect(await readStatus()).toBe("active");
  await archiveProducts(dependencies, ada, [id]);
  expect(await readStatus()).toBe("archived");
  await activateProduct(dependencies, ada, id);
  expect(await readStatus()).toBe("active");
  // Nothing changes, so nothing is recorded.
  await activateProduct(dependencies, ada, id);

  expect((await readLog(dependencies, ada)).slice(0, 4)).toEqual([
    "Changed the Product Status of Oak side table from Archived to Active",
    "Changed the Product Status of Oak side table from Active to Archived",
    "Changed the Product Status of Oak side table from Draft to Active",
    "Created the Product Oak side table",
  ]);
  await expect(activateProduct(dependencies, ada, "made-up")).rejects.toThrow(
    "This Product no longer exists.",
  );
});

test("several Products are archived at once, each with its own entry in the log", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const ids = await fillProducts(dependencies, ada, {
    Armchair: { categoryId },
    Bench: { categoryId },
    Chest: { categoryId },
    Desk: { categoryId },
  });
  await archiveProducts(dependencies, ada, [ids.Desk!]);
  const found = finder(dependencies, ada);

  // One of them is chosen twice, and one is archived already.
  await archiveProducts(dependencies, ada, [ids.Chest!, ids.Armchair!, ids.Chest!, ids.Desk!]);

  expect(await found({ status: "archived" })).toEqual(["Armchair", "Chest", "Desk"]);
  expect(await found({ status: "draft" })).toEqual(["Bench"]);
  expect(await found({ status: "active" })).toEqual([]);
  const log = await readLog(dependencies, ada);
  expect(log.slice(0, 3).toSorted()).toEqual([
    "Changed the Product Status of Armchair from Draft to Archived",
    "Changed the Product Status of Chest from Draft to Archived",
    "Changed the Product Status of Desk from Draft to Archived",
  ]);
});

test("archiving several Products archives none if one of them is gone", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const id = await createProduct(dependencies, ada, { ...oakTable, categoryId });

  await expect(archiveProducts(dependencies, ada, [id, "made-up"])).rejects.toThrow(
    "One of these Products no longer exists, so nothing was changed.",
  );
  await expect(archiveProducts(dependencies, ada, ["made-up"])).rejects.toThrow(
    "This Product no longer exists.",
  );
  await expect(archiveProducts(dependencies, ada, [])).rejects.toThrow(
    "Select at least one Product.",
  );

  expect((await getProduct(dependencies, ada, id))?.status).toBe("draft");
});

test("two people who archive the same Products at the same moment both succeed", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const names = Array.from({ length: 10 }, (_, index) => `Table ${index}`);
  const ids = Object.values(
    await fillProducts(
      dependencies,
      ada,
      Object.fromEntries(names.map((name) => [name, { categoryId }])),
    ),
  );

  await Promise.all([
    archiveProducts(dependencies, ada, ids),
    archiveProducts(dependencies, ada, ids.toReversed()),
  ]);

  const log = await readLog(dependencies, ada);
  expect(log.filter((entry) => entry.includes("to Archived"))).toHaveLength(10);
});

test("a Product's changes are recorded, with the old and new values", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const furniture = await addCategory(dependencies, ada, "Furniture");
  const tables = await addCategory(dependencies, ada, "Tables");
  const id = await createProduct(dependencies, ada, { ...oakTable, categoryId: furniture });

  await changeProduct(dependencies, ada, id, {
    name: "Oak table",
    description: "Solid oak.",
    categoryId: tables,
    sku: "OAK-2",
    price: "1099",
    compareAtPrice: "1250.5",
  });

  expect(await getProduct(dependencies, ada, id)).toMatchObject({
    name: "Oak table",
    description: "Solid oak.",
    category: "Tables",
    variants: [{ sku: "OAK-2", price: 1099_00, compareAtPrice: 1250_50 }],
    status: "draft",
  });
  expect((await readLog(dependencies, ada)).slice(0, 6)).toEqual([
    'Set the "compare at" price of Oak table to $1,250.50',
    "Changed the price of Oak table from $129.50 to $1,099.00",
    "Changed the SKU of Oak table from OAK-1 to OAK-2",
    "Changed the Category of Oak table from Furniture to Tables",
    "Changed the description of Oak table",
    "Renamed the Product Oak side table to Oak table",
  ]);
});

test("changing a Product leaves what is left out, and records nothing that stayed the same", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const filled = { ...oakTable, compareAtPrice: "149", categoryId };
  const id = await createProduct(dependencies, ada, filled);
  const before = await getProduct(dependencies, ada, id);
  const log = await listActivity(dependencies, ada);

  await changeProduct(dependencies, ada, id, {});
  await changeProduct(dependencies, ada, id, filled);
  expect(await getProduct(dependencies, ada, id)).toEqual(before);
  expect(await listActivity(dependencies, ada)).toEqual(log);

  await changeProduct(dependencies, ada, id, { compareAtPrice: "" });
  expect(await getProduct(dependencies, ada, id)).toEqual({
    ...before,
    variants: [{ ...before!.variants[0]!, compareAtPrice: null }],
  });
  expect((await readLog(dependencies, ada))[0]).toBe(
    'Removed the "compare at" price of Oak side table, which was $149.00',
  );
});

test("old prices in the log keep the currency they were in", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const id = await createProduct(dependencies, ada, { ...oakTable, categoryId });
  await changeProduct(dependencies, ada, id, { price: "10" });

  await changeStoreSettings(dependencies, ada, { currency: "EUR" });

  await changeProduct(dependencies, ada, id, { price: "11" });
  const log = await readLog(dependencies, ada);
  expect(log[0]).toBe("Changed the price of Oak side table from €10.00 to €11.00");
  expect(log[2]).toBe("Changed the price of Oak side table from $129.50 to $10.00");
});

test("a change follows the same rules as a new Product", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const id = await createProduct(dependencies, ada, {
    ...oakTable,
    price: "20",
    compareAtPrice: "25",
    categoryId,
  });
  await createProduct(dependencies, ada, { ...oakTable, sku: "OAK-2", categoryId });
  const before = await getProduct(dependencies, ada, id);
  const log = await listActivity(dependencies, ada);

  for (const [changes, problem] of [
    // Each alone would do, but not with the other price as it is.
    [{ price: "25" }, 'The "compare at" price must be higher than the price.'],
    [{ compareAtPrice: "20" }, 'The "compare at" price must be higher than the price.'],
    [{ sku: "oak-2" }, "Another Product already has this SKU."],
    [{ categoryId: "made-up" }, "This Category no longer exists. Choose another."],
    [{ name: "" }, "Enter a name."],
  ] as const) {
    await expect(changeProduct(dependencies, ada, id, changes)).rejects.toThrow(problem);
  }
  await expect(changeProduct(dependencies, ada, "made-up", { name: "Desk" })).rejects.toThrow(
    "This Product no longer exists.",
  );

  expect(await getProduct(dependencies, ada, id)).toEqual(before);
  expect(await listActivity(dependencies, ada)).toEqual(log);
  // Its own SKU is not in the way, also when only the capitals change.
  await changeProduct(dependencies, ada, id, { sku: "oak-1" });
});

test("two people who change a Product at the same moment are both recorded with what they changed", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const id = await createProduct(dependencies, ada, { ...oakTable, price: "1", categoryId });

  await Promise.all([
    changeProduct(dependencies, ada, id, { price: "2" }),
    changeProduct(dependencies, ada, id, { price: "3" }),
  ]);

  // Whoever came second changed what the first one left.
  const [last, first] = await readLog(dependencies, ada);
  const twice = [
    "Changed the price of Oak side table from $1.00 to $2.00",
    "Changed the price of Oak side table from $2.00 to $3.00",
  ];
  const otherWay = [
    "Changed the price of Oak side table from $1.00 to $3.00",
    "Changed the price of Oak side table from $3.00 to $2.00",
  ];
  expect([twice, otherWay]).toContainEqual([first, last]);
});

test("a Product that was never ordered can be deleted, and its SKU used again", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const id = await createProduct(dependencies, ada, { ...oakTable, categoryId });
  await activateProduct(dependencies, ada, id);

  await deleteProduct(dependencies, ada, id);

  expect(await getProduct(dependencies, ada, id)).toBeNull();
  expect((await listProducts(dependencies, ada)).total).toBe(0);
  expect((await listActivity(dependencies, ada)).entries[0]).toMatchObject({
    by: "Ada Park",
    description: "Deleted the Product Oak side table",
  });
  await expect(deleteProduct(dependencies, ada, id)).rejects.toThrow(
    "This Product no longer exists.",
  );
  await createProduct(dependencies, ada, { ...oakTable, categoryId });
});

test("a Product that was ordered cannot be deleted, but can be archived", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const id = await createProduct(dependencies, ada, { ...oakTable, categoryId });
  const { variants } = (await getProduct(dependencies, ada, id))!;
  await orderVariant(dependencies, ada, variants[0]!.id);
  const log = await listActivity(dependencies, ada);

  await expect(deleteProduct(dependencies, ada, id)).rejects.toThrow(RefusedError);
  await expect(deleteProduct(dependencies, ada, id)).rejects.toThrow(
    "Oak side table has been ordered, so it cannot be deleted. Archive it instead.",
  );

  expect(await getProduct(dependencies, ada, id)).toMatchObject({ isOrdered: true });
  expect(await listActivity(dependencies, ada)).toEqual(log);
  await archiveProducts(dependencies, ada, [id]);
  expect(await getProduct(dependencies, ada, id)).toMatchObject({ status: "archived" });
  await expect(deleteProduct(dependencies, ada, id)).rejects.toThrow("It is archived already.");
});

test("a Product that is ordered just as it is deleted keeps it or is gone", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const categoryId = await addCategory(dependencies, ada, "Furniture");

  // Several rounds, because one could go well by luck.
  for (let round = 0; round < 10; round++) {
    const sku = `OAK-${round}`;
    const id = await createProduct(dependencies, ada, { ...oakTable, sku, categoryId });
    const { variants } = (await getProduct(dependencies, ada, id))!;
    const place = await prepareOrder(dependencies, ada, variants[0]!.id);
    const [ordering, deleting] = await Promise.allSettled([
      place(),
      deleteProduct(dependencies, ada, id),
    ]);

    const isKept = (await getProduct(dependencies, ada, id)) !== null;
    expect(ordering.status).toBe(isKept ? "fulfilled" : "rejected");
    expect(deleting.status).toBe(isKept ? "rejected" : "fulfilled");
    if (deleting.status === "rejected") expect(deleting.reason).toBeInstanceOf(RefusedError);
  }
});

test("Support sees the Products but cannot change them", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const categoryId = await addCategory(dependencies, ada, "Furniture");
  const id = await createProduct(dependencies, ada, { ...oakTable, categoryId });
  const before = await getProduct(dependencies, support, id);

  for (const attempt of [
    () => createProduct(dependencies, support, { ...oakTable, sku: "OAK-2", categoryId }),
    () => changeProduct(dependencies, support, id, { price: "1" }),
    () => activateProduct(dependencies, support, id),
    () => archiveProducts(dependencies, support, [id]),
    () => deleteProduct(dependencies, support, id),
  ]) {
    await expect(attempt()).rejects.toThrow(NotAllowedError);
  }

  expect(before).toMatchObject({ name: "Oak side table", variants: [{ price: 129_50 }] });
  expect(await getProduct(dependencies, support, id)).toEqual(before);
  expect(await finder(dependencies, support)()).toEqual(["Oak side table"]);
});
