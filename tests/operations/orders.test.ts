import { expect } from "vitest";
import { listActivity } from "@/operations/activity";
import { changeCustomer, createCustomer } from "@/operations/customers";
import type { Dependencies } from "@/operations/dependencies";
import { getStock, listMovements, listStock, recordMovement } from "@/operations/inventory";
import {
  createOrder,
  getOrder,
  getOrderTerms,
  getSellable,
  listCustomerOrders,
  listOrders,
  listSellable,
} from "@/operations/orders";
import { NotAllowedError } from "@/operations/permissions";
import {
  activateProduct,
  archiveProducts,
  changeProduct,
  createProduct,
  getProduct,
} from "@/operations/products";
import { RefusedError } from "@/operations/refused-error";
import type { StaffMember } from "@/operations/staff-member";
import { changeStoreSettings, getStoreSettings } from "@/operations/store-settings";
import { changeVariant, setVariantOnSale } from "@/operations/variants";
import { test, type TestDependencies } from "../support/operations";
import { addCategory, join, setOptions, setUpFernway } from "../support/store";

type NewProduct = { name: string; sku?: string; price?: string; stock?: number };

/** Puts a Product without Options on sale, with this much stock. Returns its id and its Variant's. */
async function sell(
  dependencies: Dependencies,
  actor: StaffMember,
  { name, sku = name, price = "10", stock = 10 }: NewProduct,
) {
  const productId = await createProduct(dependencies, actor, {
    name,
    sku,
    price,
    description: "",
    compareAtPrice: "",
    categoryId: await addCategory(dependencies, actor, `Category of ${name}`),
  });
  await activateProduct(dependencies, actor, productId);
  const { rows } = await listStock(dependencies, actor);
  const { id } = rows.find((row) => row.productId === productId)!;
  if (stock > 0) {
    await recordMovement(dependencies, actor, id, { kind: "restock", quantity: String(stock) });
  }
  return { productId, id };
}

const cleo = { name: "Cleo Lund", email: "cleo@example.com", phone: "", address: "" };

const addBo = (dependencies: Dependencies, actor: StaffMember) =>
  createCustomer(dependencies, actor, {
    name: "Bo Reyes",
    email: "bo@example.com",
    phone: "",
    address: "1 Fern Way\nPortland, OR 97201",
  });

test("a Manager places an Order, which adds up and is listed", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  await changeStoreSettings(dependencies, ada, { taxRate: "8.25", shippingFee: "4.90" });
  const customerId = await addBo(dependencies, manager);
  const table = await sell(dependencies, manager, {
    name: "Oak table",
    sku: "OAK",
    price: "129.50",
  });
  const mug = await sell(dependencies, manager, { name: "Mug", sku: "MUG", price: "7.95" });

  const number = await createOrder(dependencies, manager, {
    customerId,
    lines: [
      { variantId: table.id, quantity: "1" },
      { variantId: mug.id, quantity: "3" },
    ],
  });

  expect(number).toBe(1001);
  expect(await getOrder(dependencies, manager, number)).toMatchObject({
    number: 1001,
    customer: { id: customerId, name: "Bo Reyes" },
    placedAt: new Date("2026-03-10T09:00:00Z"),
    placedBy: "Cleo Hart",
    address: "1 Fern Way\nPortland, OR 97201",
    paymentStatus: "unpaid",
    fulfillmentStatus: "unfulfilled",
    lines: [
      { name: "Oak table", sku: "OAK", price: 129_50, quantity: 1 },
      { name: "Mug", sku: "MUG", price: 7_95, quantity: 3 },
    ],
    goods: 153_35,
    taxRate: 8250,
    // 12.651375 of tax. The shipping fee is not taxed.
    tax: 12_65,
    shippingFee: 4_90,
    total: 170_90,
  });
  expect((await listOrders(dependencies, manager)).rows).toEqual([
    {
      id: "1001",
      number: 1001,
      customerId,
      customer: "Bo Reyes",
      placedAt: new Date("2026-03-10T09:00:00Z"),
      paymentStatus: "unpaid",
      fulfillmentStatus: "unfulfilled",
      total: 170_90,
    },
  ]);
});

/** Orders this many of each Variant. */
const order = (
  dependencies: Dependencies,
  actor: StaffMember,
  customerId: string,
  quantities: Record<string, number>,
) =>
  createOrder(dependencies, actor, {
    customerId,
    lines: Object.entries(quantities).map(([variantId, quantity]) => ({
      variantId,
      quantity: String(quantity),
    })),
  });

const readStock = async (dependencies: Dependencies, actor: StaffMember, id: string) =>
  (await getStock(dependencies, actor, id))?.stock;

test("an Order takes its Variants out of stock, as movements that say which Order", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const table = await sell(dependencies, ada, { name: "Oak table", stock: 5 });
  const mug = await sell(dependencies, ada, { name: "Mug", stock: 3 });

  const number = await order(dependencies, ada, customerId, { [table.id]: 2, [mug.id]: 3 });

  expect(await readStock(dependencies, ada, table.id)).toBe(3);
  expect(await readStock(dependencies, ada, mug.id)).toBe(0);
  expect((await listMovements(dependencies, ada, table.id)).rows).toMatchObject([
    { reason: "order", quantity: -2, stockAfter: 3, by: "Ada Park", orderNumber: number },
    { reason: "restock", quantity: 5, stockAfter: 5, orderNumber: null },
  ]);
  expect((await listActivity(dependencies, ada)).entries[0]).toMatchObject({
    by: "Ada Park",
    description: "Created Order #1001 for Bo Reyes",
  });
});

test("an Order that exceeds stock is refused, naming the Variant, and nothing is saved", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const table = await sell(dependencies, ada, { name: "Oak table", stock: 5 });
  const mug = await sell(dependencies, ada, { name: "Mug", stock: 3 });
  const rug = await sell(dependencies, ada, { name: "Rug", stock: 0 });
  const log = await listActivity(dependencies, ada);
  const attempt = (quantities: Record<string, number>) =>
    order(dependencies, ada, customerId, quantities);

  const tooMany = { [table.id]: 1, [mug.id]: 4 };
  await expect(attempt(tooMany)).rejects.toThrow(RefusedError);
  await expect(attempt(tooMany)).rejects.toThrow("There are only 3 of Mug in stock.");
  await expect(attempt({ [rug.id]: 1, [mug.id]: 1200 })).rejects.toThrow(
    "Rug is out of stock. There are only 3 of Mug in stock.",
  );

  expect((await listOrders(dependencies, ada)).total).toBe(0);
  expect(await readStock(dependencies, ada, table.id)).toBe(5);
  expect(await readStock(dependencies, ada, mug.id)).toBe(3);
  expect(await listActivity(dependencies, ada)).toEqual(log);
  // Everything that there is can still be ordered, and no number was lost.
  expect(await attempt({ [table.id]: 5, [mug.id]: 3 })).toBe(1001);
  expect(await attempt({ [table.id]: 1 }).catch(() => "refused")).toBe("refused");
});

test("when people order the last one at the same moment, exactly one succeeds", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const table = await sell(dependencies, ada, { name: "Oak table", stock: 0 });
  const mug = await sell(dependencies, ada, { name: "Mug", stock: 100 });

  // Several rounds, because one could go well by luck.
  for (let round = 0; round < 10; round++) {
    await recordMovement(dependencies, ada, table.id, { kind: "restock", quantity: "1" });
    // In a different order each, so that they could also end up waiting for one another.
    const outcomes = await Promise.allSettled([
      order(dependencies, ada, customerId, { [table.id]: 1, [mug.id]: 1 }),
      order(dependencies, ada, customerId, { [mug.id]: 1, [table.id]: 1 }),
      order(dependencies, ada, customerId, { [table.id]: 1 }),
    ]);

    const refusals = outcomes.flatMap((it) => (it.status === "rejected" ? [it.reason] : []));
    expect(refusals.map(({ message }) => message)).toEqual([
      "Oak table is out of stock.",
      "Oak table is out of stock.",
    ]);
    expect(await readStock(dependencies, ada, table.id)).toBe(0);
  }

  const { rows } = await listOrders(dependencies, ada);
  expect(rows).toHaveLength(10);
  expect(new Set(rows.map(({ number }) => number)).size).toBe(10);
});

test("only Variants on sale, of Active Products, can be ordered", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const shirt = await sell(dependencies, ada, { name: "T-shirt" });
  await setOptions(dependencies, ada, shirt.productId, { Size: ["S", "M"] });
  const table = await sell(dependencies, ada, { name: "Oak table" });
  const rug = await createProduct(dependencies, ada, {
    name: "Rug",
    sku: "RUG",
    price: "10",
    description: "",
    compareAtPrice: "",
    categoryId: await addCategory(dependencies, ada, "Textiles"),
  });
  const draft = (await getProduct(dependencies, ada, rug))!.variants[0]!;
  await recordMovement(dependencies, ada, draft.id, { kind: "restock", quantity: "5" });
  const attempt = (id: string) => order(dependencies, ada, customerId, { [id]: 1 });

  await setVariantOnSale(dependencies, ada, shirt.productId, shirt.id, false);
  await expect(attempt(shirt.id)).rejects.toThrow(RefusedError);
  await expect(attempt(shirt.id)).rejects.toThrow("T-shirt, S is not on sale.");
  await expect(attempt(draft.id)).rejects.toThrow("Rug is not on sale.");
  await archiveProducts(dependencies, ada, [table.productId]);
  await expect(attempt(table.id)).rejects.toThrow("Oak table is not on sale.");
  await expect(attempt("made-up")).rejects.toThrow("One of the Variants no longer exists.");

  expect((await listOrders(dependencies, ada)).total).toBe(0);
  await setVariantOnSale(dependencies, ada, shirt.productId, shirt.id, true);
  await attempt(shirt.id);
  await activateProduct(dependencies, ada, rug);
  await attempt(draft.id);
});

test("a Product that is archived just as it is ordered is either still sold or not", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const { id, productId } = await sell(dependencies, ada, { name: "T-shirt", stock: 100 });
  await setOptions(dependencies, ada, productId, { Size: ["S", "M"] });
  const { variants } = (await getProduct(dependencies, ada, productId))!;
  const [, medium] = variants;
  await recordMovement(dependencies, ada, medium!.id, { kind: "restock", quantity: "100" });

  // Neither may fail for another reason, such as both waiting for each other.
  for (let round = 0; round < 10; round++) {
    const [ordering, changing] = await Promise.allSettled([
      order(dependencies, ada, customerId, { [medium!.id]: 1, [id]: 1 }),
      round % 2 === 0
        ? archiveProducts(dependencies, ada, [productId])
        : setVariantOnSale(dependencies, ada, productId, id, false),
    ]);
    expect(changing.status).toBe("fulfilled");
    if (ordering.status === "rejected") expect(ordering.reason).toBeInstanceOf(RefusedError);
    await activateProduct(dependencies, ada, productId);
    await setVariantOnSale(dependencies, ada, productId, id, true);
  }
});

test("an Order needs a Customer and something to order", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const { id } = await sell(dependencies, ada, { name: "Oak table" });
  const line = (quantity: string) => ({ variantId: id, quantity });
  const attempt = (input: object) =>
    createOrder(dependencies, ada, { customerId, lines: [line("1")], ...input });

  await expect(attempt({ customerId: "" })).rejects.toThrow("Choose a Customer.");
  await expect(attempt({ customerId: "made-up" })).rejects.toThrow(
    "This Customer no longer exists.",
  );
  await expect(attempt({ lines: [] })).rejects.toThrow("Add at least one Variant.");
  for (const quantity of ["", "0", "-1", "1.5", "two", "1000001"]) {
    await expect(attempt({ lines: [line(quantity)] })).rejects.toThrow(
      "Enter a quantity that is a whole number from 1 to 1000000.",
    );
  }
  await expect(attempt({ lines: [line("1"), line("2")] })).rejects.toThrow(
    "Oak table is in the Order twice.",
  );
  await expect(attempt({ shippingFee: "free" })).rejects.toThrow("Enter a shipping fee");
  expect((await listOrders(dependencies, ada)).total).toBe(0);
});

test("Support can view Orders but not create them", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const customerId = await addBo(dependencies, ada);
  const { id } = await sell(dependencies, ada, { name: "Oak table" });
  const number = await order(dependencies, ada, customerId, { [id]: 1 });

  await expect(order(dependencies, support, customerId, { [id]: 1 })).rejects.toThrow(
    NotAllowedError,
  );

  expect(await getOrder(dependencies, support, number)).toMatchObject({ number: 1001 });
  expect((await listOrders(dependencies, support)).total).toBe(1);
  expect(await readStock(dependencies, ada, id)).toBe(9);
  expect(await getOrder(dependencies, support, 1)).toBeNull();
});

test.for([
  // 0.825 of tax, of which half a cent counts as a whole one.
  { price: "10", quantity: 1, taxRate: "8.25", tax: 83, total: 10_83 },
  { price: "0.05", quantity: 3, taxRate: "10", tax: 2, total: 17 },
  // 1.4947 of tax for the three together. Rounded for each of them, it would be 1.50.
  { price: "5.99", quantity: 3, taxRate: "8.318", tax: 1_49, total: 19_46 },
  { price: "1.10", quantity: 3, taxRate: "0", tax: 0, total: 3_30 },
  // Too large to multiply without losing cents.
  {
    price: "999999999.99",
    quantity: 1,
    taxRate: "33.333",
    tax: 333_330_000_00,
    total: 1_333_329_999_99,
  },
])(
  "$quantity for $price each, with $taxRate% of tax, comes to the exact cent",
  async ({ price, quantity, taxRate, tax, total }, { dependencies }) => {
    const ada = await setUpFernway(dependencies);
    await changeStoreSettings(dependencies, ada, { taxRate });
    const customerId = await addBo(dependencies, ada);
    const { id } = await sell(dependencies, ada, { name: "Oak table", price });

    const number = await order(dependencies, ada, customerId, { [id]: quantity });

    expect(await getOrder(dependencies, ada, number)).toMatchObject({ tax, total });
    expect((await listOrders(dependencies, ada)).rows).toMatchObject([{ total }]);
  },
);

test("an Order can have a shipping fee and an address of its own", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await changeStoreSettings(dependencies, ada, { taxRate: "10", shippingFee: "4.90" });
  const customerId = await addBo(dependencies, ada);
  const { id } = await sell(dependencies, ada, { name: "Oak table", price: "100" });
  const place = (chosen: object) =>
    createOrder(dependencies, ada, {
      customerId,
      lines: [{ variantId: id, quantity: "1" }],
      ...chosen,
    });

  const express = await place({ shippingFee: "25", address: " 2 Oak Lane\r\nSalem " });
  const collected = await place({ shippingFee: "0", address: "" });
  const usual = await place({});

  // The tax is the same, because it is not on the shipping fee.
  expect(await getOrder(dependencies, ada, express)).toMatchObject({
    shippingFee: 25_00,
    tax: 10_00,
    total: 135_00,
    address: "2 Oak Lane\nSalem",
  });
  expect(await getOrder(dependencies, ada, collected)).toMatchObject({
    shippingFee: 0,
    tax: 10_00,
    total: 110_00,
    address: null,
  });
  expect(await getOrder(dependencies, ada, usual)).toMatchObject({
    shippingFee: 4_90,
    total: 114_90,
    address: "1 Fern Way\nPortland, OR 97201",
  });
});

test("an Order cannot be worth more than an amount can hold", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const { id } = await sell(dependencies, ada, { name: "Yacht", price: "500000000" });

  await expect(order(dependencies, ada, customerId, { [id]: 2 })).rejects.toThrow(
    "The goods in an Order can be worth at most $999,999,999.99.",
  );
});

test("an Order is refused if it no longer comes to what was quoted", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const { id, productId } = await sell(dependencies, ada, { name: "Oak table", price: "100" });
  await changeProduct(dependencies, ada, productId, { price: "120" });
  const place = (total: number, currency: "USD" | "EUR" = "USD") =>
    createOrder(dependencies, ada, {
      customerId,
      lines: [{ variantId: id, quantity: "1" }],
      quoted: { total, currency },
    });

  await expect(place(100_00)).rejects.toThrow(
    "The total is now $120.00 instead of $100.00, because a price, the tax rate or the currency has changed.",
  );
  await expect(place(120_00, "EUR")).rejects.toThrow("The total is now $120.00 instead of €120.00");
  expect((await listOrders(dependencies, ada)).total).toBe(0);
  await place(120_00);
});

test("an Order that is placed again from the same draft is still only one", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const table = await sell(dependencies, ada, { name: "Oak table", stock: 2 });
  const input = {
    draftId: "6f1c1d2e-7d8a-4a63-9a41-0f1d5b8a2c11",
    customerId,
    lines: [{ variantId: table.id, quantity: "2" }],
    address: "2 Oak Lane",
    shippingFee: "5",
    quoted: { total: 25_00, currency: "USD" as const },
  };

  // Nothing is left in stock after the first, which does not matter to the others.
  const place = () => createOrder(dependencies, ada, input);
  expect(await Promise.all([place(), place(), place()])).toEqual([1001, 1001, 1001]);
  await changeProduct(dependencies, ada, table.productId, { price: "99" });
  expect(await place()).toBe(1001);
  expect((await listOrders(dependencies, ada)).total).toBe(1);
  expect(await readStock(dependencies, ada, table.id)).toBe(0);

  await recordMovement(dependencies, ada, table.id, { kind: "restock", quantity: "5" });
  const unquoted = { ...input, quoted: undefined };
  for (const change of [
    { lines: [{ variantId: table.id, quantity: "1" }] },
    { address: "" },
    { shippingFee: "6" },
    { customerId: await createCustomer(dependencies, ada, cleo) },
  ]) {
    const again = createOrder(dependencies, ada, { ...unquoted, ...change });
    await expect(again).rejects.toThrow(
      "This was already placed as Order #1001, without your latest changes.",
    );
    await expect(again).rejects.toMatchObject({ number: 1001 });
  }
  const another = { ...unquoted, draftId: "0b0f6f0e-52a5-4d5b-8a43-3b8b6d1f7e22" };
  expect(await createOrder(dependencies, ada, another)).not.toBe(1001);
  expect((await listOrders(dependencies, ada)).total).toBe(2);
});

test("an Order stays as it was when Products, Variants, settings and its Customer change", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await changeStoreSettings(dependencies, ada, { taxRate: "10", shippingFee: "4.90" });
  const customerId = await addBo(dependencies, ada);
  const shirt = await sell(dependencies, ada, { name: "T-shirt", sku: "TEE", price: "20" });
  await setOptions(dependencies, ada, shirt.productId, { Size: ["S", "M"] });
  const number = await order(dependencies, ada, customerId, { [shirt.id]: 2 });
  const before = await getOrder(dependencies, ada, number);
  expect(before).toMatchObject({
    lines: [{ name: "T-shirt, S", sku: "TEE", price: 20_00, quantity: 2 }],
    total: 48_90,
  });

  await changeProduct(dependencies, ada, shirt.productId, { name: "Tee" });
  await changeVariant(dependencies, ada, shirt.productId, shirt.id, { sku: "NEW", price: "35" });
  await setVariantOnSale(dependencies, ada, shirt.productId, shirt.id, false);
  await archiveProducts(dependencies, ada, [shirt.productId]);
  await changeStoreSettings(dependencies, ada, { taxRate: "20", shippingFee: "9" });
  await changeCustomer(dependencies, ada, customerId, { address: "3 Elm Street" });

  expect(await getOrder(dependencies, ada, number)).toEqual(before);
  expect((await listOrders(dependencies, ada)).rows).toMatchObject([{ total: 48_90 }]);
});

test("the Store's currency is locked once an Order exists", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const { id } = await sell(dependencies, ada, { name: "Oak table" });
  await changeStoreSettings(dependencies, ada, { currency: "EUR" });
  expect(await getStoreSettings(dependencies, ada)).toMatchObject({ isCurrencyLocked: false });
  await order(dependencies, ada, customerId, { [id]: 1 });

  const change = () =>
    changeStoreSettings(dependencies, ada, { currency: "USD", timeZone: "Europe/Berlin" });
  await expect(change()).rejects.toThrow(RefusedError);
  await expect(change()).rejects.toThrow("The currency can no longer change");

  expect(await getStoreSettings(dependencies, ada)).toMatchObject({
    currency: "EUR",
    timeZone: "UTC",
    isCurrencyLocked: true,
  });
  await changeStoreSettings(dependencies, ada, { currency: "EUR", timeZone: "Europe/Berlin" });
});

/** Three Orders on three days, for Bo, Cy and Bo again. */
async function fillOrders(dependencies: TestDependencies, actor: StaffMember) {
  const bo = await addBo(dependencies, actor);
  const cy = await createCustomer(dependencies, actor, {
    name: "Cy Lund",
    email: "",
    phone: "555 1002",
    address: "",
  });
  const { id } = await sell(dependencies, actor, { name: "Oak table", price: "10" });
  const placeAt = (moment: string, customerId: string, quantity: number) => {
    dependencies.clock.set(new Date(moment));
    return order(dependencies, actor, customerId, { [id]: quantity });
  };
  await placeAt("2026-03-10T09:00:00Z", bo, 2);
  // Already the 12th in Berlin.
  await placeAt("2026-03-11T23:30:00Z", cy, 3);
  await placeAt("2026-03-13T09:00:00Z", bo, 1);
  return { bo, cy };
}

test("the list of Orders can be searched, filtered and sorted", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await fillOrders(dependencies, ada);
  const find = async (view: Parameters<typeof listOrders>[2]) =>
    (await listOrders(dependencies, ada, view)).rows.map(({ number }) => number);

  // The latest first.
  expect(await find({})).toEqual([1003, 1002, 1001]);
  expect(await find({ direction: "asc" })).toEqual([1001, 1002, 1003]);
  expect(await find({ sort: "total" })).toEqual([1002, 1001, 1003]);
  expect(await find({ sort: "customer", direction: "asc" })).toEqual([1003, 1001, 1002]);

  expect(await find({ search: "#1002" })).toEqual([1002]);
  // Not also by a phone number that has it.
  expect(await find({ search: "1003" })).toEqual([1003]);
  expect(await find({ search: "LUND" })).toEqual([1002]);
  expect(await find({ search: "bo@example" })).toEqual([1003, 1001]);
  expect(await find({ search: "nobody" })).toEqual([]);

  expect(await find({ payment: "unpaid", fulfillment: "unfulfilled" })).toHaveLength(3);
  expect(await find({ payment: "paid" })).toEqual([]);
  expect(await find({ fulfillment: "shipped" })).toEqual([]);

  expect(await find({ from: "2026-03-11" })).toEqual([1003, 1002]);
  expect(await find({ from: "2026-03-11", to: "2026-03-11" })).toEqual([1002]);
  await changeStoreSettings(dependencies, ada, { timeZone: "Europe/Berlin" });
  expect(await find({ from: "2026-03-11", to: "2026-03-11" })).toEqual([]);
  expect(await find({ to: "2026-03-12" })).toEqual([1002, 1001]);
});

test("a Customer's own Orders can be listed", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const { bo, cy } = await fillOrders(dependencies, ada);
  const find = async (id: string, view = {}) =>
    (await listCustomerOrders(dependencies, support, id, view)).rows.map(({ number }) => number);

  expect(await find(bo)).toEqual([1003, 1001]);
  expect(await find(cy)).toEqual([1002]);
  expect(await find(bo, { fulfillment: "delivered" })).toEqual([]);
  expect(await find("made-up")).toEqual([]);
});

test("a long list of Orders comes in pages", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const customerId = await addBo(dependencies, ada);
  const { id } = await sell(dependencies, ada, { name: "Oak table", stock: 27 });
  for (let count = 0; count < 27; count++) {
    await order(dependencies, ada, customerId, { [id]: 1 });
  }

  const last = await listOrders(dependencies, ada, { page: 2 });

  expect(last).toMatchObject({ total: 27, page: 2, pageCount: 2 });
  expect(last.rows.map(({ number }) => number)).toEqual([1002, 1001]);
});

test("whoever creates an Order can look up what is on sale, and on which terms", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const support = await join(dependencies, ada, "support");
  await changeStoreSettings(dependencies, ada, { taxRate: "8.25", shippingFee: "4.90" });
  const shirt = await sell(dependencies, ada, { name: "T-shirt", sku: "TEE", price: "20" });
  await setOptions(dependencies, ada, shirt.productId, { Size: ["S", "M", "L"] });
  const { variants } = (await getProduct(dependencies, ada, shirt.productId))!;
  const large = variants[2]!;
  await setVariantOnSale(dependencies, ada, shirt.productId, large.id, false);
  const table = await sell(dependencies, ada, { name: "Oak table", sku: "OAK", stock: 4 });
  const rug = await sell(dependencies, ada, { name: "Rug" });
  await archiveProducts(dependencies, ada, [rug.productId]);
  const find = async (search?: string) =>
    (await listSellable(dependencies, manager, search)).rows.map(({ name }) => name);

  expect(await find()).toEqual(["Oak table", "T-shirt, S", "T-shirt, M"]);
  expect(await find("shirt, m")).toEqual(["T-shirt, M"]);
  expect(await find("oak")).toEqual(["Oak table"]);
  expect(await find("rug")).toEqual([]);
  expect(await listSellable(dependencies, manager, "OAK")).toEqual({
    total: 1,
    rows: [{ id: table.id, name: "Oak table", sku: "OAK", price: 10_00, stock: 4, image: null }],
  });
  const known = await getSellable(dependencies, manager, [large.id, table.id, rug.id]);
  expect(known.map(({ name }) => name)).toEqual(["Oak table"]);
  expect(await getOrderTerms(dependencies, manager)).toEqual({
    currency: "USD",
    taxRate: 8250,
    shippingFee: 4_90,
  });

  for (const attempt of [
    () => listSellable(dependencies, support),
    () => getSellable(dependencies, support, [table.id]),
    () => getOrderTerms(dependencies, support),
  ]) {
    await expect(attempt()).rejects.toThrow(NotAllowedError);
  }
});
