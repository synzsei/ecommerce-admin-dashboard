import { expect } from "vitest";
import { listActivity } from "@/operations/activity";
import {
  createCategory,
  deleteCategory,
  listCategories,
  listCategoryChoices,
  renameCategory,
} from "@/operations/categories";
import type { Dependencies } from "@/operations/dependencies";
import { NotAllowedError } from "@/operations/permissions";
import { RefusedError } from "@/operations/refused-error";
import type { StaffMember } from "@/operations/staff-member";
import { test } from "../support/operations";
import { addProduct, join, setUpFernway } from "../support/store";

async function readNames(dependencies: Dependencies, actor: StaffMember) {
  return (await listCategories(dependencies, actor)).rows.map(({ name }) => name);
}

async function idOf(dependencies: Dependencies, actor: StaffMember, name: string) {
  const { rows } = await listCategories(dependencies, actor, { search: name });
  return rows.find((category) => category.name === name)!.id;
}

test("a Manager creates a Category, which is listed and recorded", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");

  await createCategory(dependencies, manager, "  Table   lamps ");

  const { rows } = await listCategories(dependencies, manager);
  expect(rows).toMatchObject([{ name: "Table lamps", products: 0 }]);
  const { entries } = await listActivity(dependencies, ada);
  expect(entries[0]).toMatchObject({
    by: "Cleo Hart",
    description: "Created the Category Table lamps",
  });
});

test("a Category's name can be used once, however it is capitalized", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await createCategory(dependencies, ada, "Lighting");
  await createCategory(dependencies, ada, "Rugs");
  const rugs = await idOf(dependencies, ada, "Rugs");
  const log = await listActivity(dependencies, ada);

  for (const attempt of [
    () => createCategory(dependencies, ada, "lighting"),
    () => createCategory(dependencies, ada, " LIGHTING "),
    () => renameCategory(dependencies, ada, rugs, "lightinG"),
  ]) {
    await expect(attempt()).rejects.toThrow(RefusedError);
    await expect(attempt()).rejects.toThrow("There is already a Category with this name.");
  }

  expect((await readNames(dependencies, ada)).toSorted()).toEqual(["Lighting", "Rugs"]);
  expect(await listActivity(dependencies, ada)).toEqual(log);
});

test("two people who create the same Category at the same moment make one", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  const outcomes = await Promise.allSettled(
    ["Rugs", "rugs", "RUGS"].map((name) => createCategory(dependencies, ada, name)),
  );

  const failures = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
  expect(failures).toEqual([expect.any(RefusedError), expect.any(RefusedError)]);
  expect(await readNames(dependencies, ada)).toHaveLength(1);
});

test("renaming a Category is recorded, unless it already had that name", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await createCategory(dependencies, ada, "lighting");
  const id = await idOf(dependencies, ada, "lighting");

  await renameCategory(dependencies, ada, id, "Lighting");
  await renameCategory(dependencies, ada, id, "Lighting");

  expect(await readNames(dependencies, ada)).toEqual(["Lighting"]);
  const { entries } = await listActivity(dependencies, ada);
  expect(entries.map(({ description }) => description)).toEqual([
    "Renamed the Category lighting to Lighting",
    "Created the Category lighting",
  ]);
  await expect(renameCategory(dependencies, ada, "made-up", "Rugs")).rejects.toThrow(RefusedError);
});

test("an empty Category can be deleted, and its name used again", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await createCategory(dependencies, ada, "Rugs");
  const id = await idOf(dependencies, ada, "Rugs");

  await deleteCategory(dependencies, ada, id);

  expect(await readNames(dependencies, ada)).toEqual([]);
  expect((await listActivity(dependencies, ada)).entries[0]).toMatchObject({
    by: "Ada Park",
    description: "Deleted the Category Rugs",
  });
  await expect(deleteCategory(dependencies, ada, id)).rejects.toThrow(RefusedError);
  await createCategory(dependencies, ada, "Rugs");
});

test("a Category that still has Products cannot be deleted", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await createCategory(dependencies, ada, "Rugs");
  const id = await idOf(dependencies, ada, "Rugs");
  await addProduct(dependencies, ada, { name: "Jute rug", categoryId: id });

  await expect(deleteCategory(dependencies, ada, id)).rejects.toThrow(RefusedError);
  await expect(deleteCategory(dependencies, ada, id)).rejects.toThrow("Rugs still has 1 Product.");

  await addProduct(dependencies, ada, { name: "Wool rug", categoryId: id });
  const log = await listActivity(dependencies, ada);
  await expect(deleteCategory(dependencies, ada, id)).rejects.toThrow("Rugs still has 2 Products.");
  expect((await listCategories(dependencies, ada)).rows).toMatchObject([
    { name: "Rugs", products: 2 },
  ]);
  expect(await listActivity(dependencies, ada)).toEqual(log);
});

test("a Category that gets a Product just as it is deleted keeps it or is gone", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  // Several rounds, because one could go well by luck.
  for (let round = 0; round < 10; round++) {
    const name = `Rugs ${round}`;
    await createCategory(dependencies, ada, name);
    const id = await idOf(dependencies, ada, name);
    const [adding, deleting] = await Promise.allSettled([
      addProduct(dependencies, ada, { name: "Jute rug", categoryId: id }),
      deleteCategory(dependencies, ada, id),
    ]);

    const isKept = (await readNames(dependencies, ada)).includes(name);
    expect(adding.status).toBe(isKept ? "fulfilled" : "rejected");
    expect(deleting.status).toBe(isKept ? "rejected" : "fulfilled");
    if (deleting.status === "rejected") expect(deleting.reason).toBeInstanceOf(RefusedError);
  }
});

test("Support sees the Categories but cannot change them", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  await createCategory(dependencies, ada, "Rugs");
  const id = await idOf(dependencies, support, "Rugs");

  for (const attempt of [
    () => createCategory(dependencies, support, "Lighting"),
    () => renameCategory(dependencies, support, id, "Lighting"),
    () => deleteCategory(dependencies, support, id),
  ]) {
    await expect(attempt()).rejects.toThrow(NotAllowedError);
  }

  expect(await readNames(dependencies, support)).toEqual(["Rugs"]);
});

test("a Category needs a name that is not too long", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);

  await expect(createCategory(dependencies, ada, "  ")).rejects.toThrow("Enter a name.");
  await expect(createCategory(dependencies, ada, "x".repeat(61))).rejects.toThrow(
    "Use at most 60 characters.",
  );
  await createCategory(dependencies, ada, "x".repeat(60));
});

/** Creates a Category for each name, with that many Products. */
async function fillCategories(
  dependencies: Dependencies,
  actor: StaffMember,
  categories: Record<string, number>,
) {
  for (const [name, products] of Object.entries(categories)) {
    await createCategory(dependencies, actor, name);
    const categoryId = await idOf(dependencies, actor, name);
    for (let number = 1; number <= products; number++) {
      await addProduct(dependencies, actor, { name: `${name} ${number}`, categoryId });
    }
  }
}

test("Categories can be searched by part of their name", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await fillCategories(dependencies, ada, { "Table lamps": 0, Tableware: 0, "100% wool": 0 });
  const found = async (search: string) =>
    (await listCategories(dependencies, ada, { search })).rows.map(({ name }) => name);

  expect(await found("TABLE")).toEqual(["Table lamps", "Tableware"]);
  expect(await found(" lamp ")).toEqual(["Table lamps"]);
  // Written as names are, however it was typed or pasted.
  expect(await found("Table   lamps")).toEqual(["Table lamps"]);
  // These mean something to a database, but not here.
  expect(await found("%")).toEqual(["100% wool"]);
  expect(await found("_")).toEqual([]);
  expect(await found("\\")).toEqual([]);
  expect(await listCategories(dependencies, ada, { search: "sofa" })).toEqual({
    rows: [],
    total: 0,
    page: 1,
    pageCount: 1,
  });
});

test("Categories can be narrowed to those with and without Products", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await fillCategories(dependencies, ada, { Lighting: 2, Rugs: 0, Tableware: 1 });
  const found = async (view: Parameters<typeof listCategories>[2]) =>
    (await listCategories(dependencies, ada, view)).rows.map(({ name }) => name);

  expect(await found({ holds: "products" })).toEqual(["Lighting", "Tableware"]);
  expect(await found({ holds: "nothing" })).toEqual(["Rugs"]);
  expect(await found({ holds: "products", search: "light" })).toEqual(["Lighting"]);
  expect(await found({ holds: "nothing", search: "light" })).toEqual([]);
});

test("Categories are sorted by name or number of Products, either way", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await fillCategories(dependencies, ada, { rugs: 1, Tableware: 0, Lighting: 1, bedding: 3 });
  const found = async (view?: Parameters<typeof listCategories>[2]) =>
    (await listCategories(dependencies, ada, view)).rows.map(({ name }) => name);

  expect(await found()).toEqual(["bedding", "Lighting", "rugs", "Tableware"]);
  expect(await found({ direction: "desc" })).toEqual(["Tableware", "rugs", "Lighting", "bedding"]);
  // Those with as many Products are in order of name.
  expect(await found({ sort: "products" })).toEqual(["Tableware", "Lighting", "rugs", "bedding"]);
  expect(await found({ sort: "products", direction: "desc" })).toEqual([
    "bedding",
    "Lighting",
    "rugs",
    "Tableware",
  ]);
});

test("Categories are listed 25 at a time", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const names = Array.from(
    { length: 51 },
    (_, index) => `Category ${String(index + 1).padStart(2, "0")}`,
  );
  await fillCategories(dependencies, ada, Object.fromEntries(names.map((name) => [name, 0])));
  const open = async (view?: Parameters<typeof listCategories>[2]) => {
    const { rows, ...rest } = await listCategories(dependencies, ada, view);
    return { first: rows[0]?.name, count: rows.length, ...rest };
  };

  const whole = { total: 51, pageCount: 3 };
  expect(await open()).toEqual({ first: "Category 01", count: 25, page: 1, ...whole });
  expect(await open({ page: 2 })).toEqual({ first: "Category 26", count: 25, page: 2, ...whole });
  expect(await open({ page: 3 })).toEqual({ first: "Category 51", count: 1, page: 3, ...whole });
  // As after deleting the only one on the last page.
  expect(await open({ page: 4 })).toEqual({ first: "Category 51", count: 1, page: 3, ...whole });
  expect(await open({ page: 2, search: "5" })).toEqual({
    first: "Category 05",
    count: 7,
    page: 1,
    total: 7,
    pageCount: 1,
  });
});

test("every Category can be chosen from, by name", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  // More than fit on a page of the list.
  const names = Array.from({ length: 26 }, (_, index) => `Rugs ${index + 10}`);
  await fillCategories(dependencies, ada, {
    ...Object.fromEntries(names.map((name) => [name, 0])),
    bedding: 0,
    Zinc: 0,
  });

  const choices = await listCategoryChoices(dependencies, support);

  expect(choices.map(({ name }) => name)).toEqual(["bedding", ...names, "Zinc"]);
  expect(choices[0]!.id).toBe(await idOf(dependencies, ada, "bedding"));
});
