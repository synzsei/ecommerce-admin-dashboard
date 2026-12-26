import { expect } from "vitest";
import { listActivity, listOrderActivity } from "@/operations/activity";
import { getCustomer } from "@/operations/customers";
import type { Dependencies } from "@/operations/dependencies";
import {
  changeNotes,
  changeTracking,
  correctAddress,
  deliverOrder,
  markOrderPaid,
  shipOrder,
  shipOrders,
} from "@/operations/order-changes";
import { getOrder, listOrders } from "@/operations/orders";
import { NotAllowedError } from "@/operations/permissions";
import { getProduct } from "@/operations/products";
import { RefusedError } from "@/operations/refused-error";
import type { StaffMember } from "@/operations/staff-member";
import { test } from "../support/operations";
import { addCategory, addProduct, join, orderVariant, setUpFernway } from "../support/store";

/** Orders one mug for Bo Reyes, as often as asked. Returns the numbers of the Orders. */
async function placeOrders(dependencies: Dependencies, actor: StaffMember, count: number) {
  const categoryId = await addCategory(dependencies, actor, "Kitchen");
  const productId = await addProduct(dependencies, actor, { name: "Mug", categoryId });
  const { variants } = (await getProduct(dependencies, actor, productId))!;
  const numbers: number[] = [];
  while (numbers.length < count) {
    numbers.push(await orderVariant(dependencies, actor, variants[0]!.id));
  }
  return numbers;
}

const placeOrder = async (dependencies: Dependencies, actor: StaffMember) =>
  (await placeOrders(dependencies, actor, 1))[0]!;

const readLog = async (dependencies: Dependencies, actor: StaffMember) =>
  (await listActivity(dependencies, actor)).entries.map(({ description }) => description);

test("a Manager records that an Order was paid, and when", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const number = await placeOrder(dependencies, manager);
  expect(await getOrder(dependencies, manager, number)).toMatchObject({ paidAt: null });

  dependencies.clock.set(new Date("2026-03-14T16:20:00Z"));
  await markOrderPaid(dependencies, manager, number);

  expect(await getOrder(dependencies, manager, number)).toMatchObject({
    paymentStatus: "paid",
    paidAt: new Date("2026-03-14T16:20:00Z"),
    fulfillmentStatus: "unfulfilled",
  });
  expect((await listOrders(dependencies, manager, { payment: "paid" })).total).toBe(1);
  expect((await listActivity(dependencies, ada)).entries[0]).toMatchObject({
    at: new Date("2026-03-14T16:20:00Z"),
    by: "Cleo Hart",
    description: "Recorded the payment of Order #1001",
  });
});

test("an Order is paid only once, also when two people record it at the same moment", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const number = await placeOrder(dependencies, ada);
  const pay = () => markOrderPaid(dependencies, ada, number);

  const outcomes = await Promise.allSettled([pay(), pay(), pay()]);

  expect(outcomes.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
  const { paidAt } = (await getOrder(dependencies, ada, number))!;
  dependencies.clock.set(new Date("2026-03-20T09:00:00Z"));
  await expect(pay()).rejects.toThrow(RefusedError);
  await expect(pay()).rejects.toThrow("Order #1001 is already Paid.");
  expect(await getOrder(dependencies, ada, number)).toMatchObject({ paidAt });
  await expect(markOrderPaid(dependencies, ada, 1)).rejects.toThrow("Order #1 does not exist.");
});

test("Support cannot record a payment", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const number = await placeOrder(dependencies, ada);
  const log = await readLog(dependencies, ada);

  await expect(markOrderPaid(dependencies, support, number)).rejects.toThrow(NotAllowedError);

  expect(await getOrder(dependencies, ada, number)).toMatchObject({ paymentStatus: "unpaid" });
  expect(await readLog(dependencies, ada)).toEqual(log);
});

const nothingYet = { carrier: "", trackingNumber: "" };

test("Support takes an unpaid Order to the door, and it can still be paid", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const number = await placeOrder(dependencies, ada);

  await shipOrder(dependencies, support, number, {
    carrier: " UPS ",
    trackingNumber: "1Z 999 AA1",
  });
  expect(await getOrder(dependencies, support, number)).toMatchObject({
    paymentStatus: "unpaid",
    fulfillmentStatus: "shipped",
    carrier: "UPS",
    trackingNumber: "1Z 999 AA1",
  });
  await deliverOrder(dependencies, support, number);
  expect(await getOrder(dependencies, support, number)).toMatchObject({
    paymentStatus: "unpaid",
    fulfillmentStatus: "delivered",
  });
  await markOrderPaid(dependencies, ada, number);

  expect(await getOrder(dependencies, ada, number)).toMatchObject({
    paymentStatus: "paid",
    fulfillmentStatus: "delivered",
  });
  expect((await readLog(dependencies, ada)).slice(0, 3)).toEqual([
    "Recorded the payment of Order #1001",
    "Marked Order #1001 Delivered",
    "Marked Order #1001 Shipped",
  ]);
});

test("an Order goes from Unfulfilled to Shipped to Delivered, and never back", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const number = await placeOrder(dependencies, ada);
  const ship = () => shipOrder(dependencies, ada, number, nothingYet);
  const deliver = () => deliverOrder(dependencies, ada, number);

  await expect(deliver()).rejects.toThrow(RefusedError);
  await expect(deliver()).rejects.toThrow(
    "Order #1001 has not been shipped yet, so it cannot be Delivered.",
  );
  await ship();
  await expect(ship()).rejects.toThrow("Order #1001 is already Shipped.");
  await deliver();
  await expect(ship()).rejects.toThrow("Order #1001 is already Delivered.");
  await expect(deliver()).rejects.toThrow("Order #1001 is already Delivered.");

  expect(await getOrder(dependencies, ada, number)).toMatchObject({
    fulfillmentStatus: "delivered",
  });
});

test("a carrier and tracking number can follow after shipping, but not come before", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const number = await placeOrder(dependencies, ada);
  const change = (input: Parameters<typeof changeTracking>[3]) =>
    changeTracking(dependencies, support, number, input);

  await expect(change({ carrier: "UPS" })).rejects.toThrow("Order #1001 has not been shipped yet.");
  await shipOrder(dependencies, support, number, nothingYet);
  expect(await getOrder(dependencies, support, number)).toMatchObject({
    carrier: null,
    trackingNumber: null,
  });

  await change({ carrier: "UPS", trackingNumber: "1Z999" });
  await deliverOrder(dependencies, support, number);
  await change({ trackingNumber: "1Z998" });
  // Nothing new, so nothing to record.
  await change({ carrier: "UPS", trackingNumber: "1Z998" });
  await expect(change({ carrier: "x".repeat(61) })).rejects.toThrow(
    "Use at most 60 characters for the carrier.",
  );
  await expect(change({ trackingNumber: "x".repeat(101) })).rejects.toThrow(
    "Use at most 100 characters for the tracking number.",
  );

  expect(await getOrder(dependencies, support, number)).toMatchObject({
    carrier: "UPS",
    trackingNumber: "1Z998",
  });
  // Without the numbers, which lead to where the Customer lives.
  expect((await readLog(dependencies, ada)).slice(0, 5)).toEqual([
    "Changed the tracking number of Order #1001",
    "Marked Order #1001 Delivered",
    "Changed the tracking number of Order #1001",
    "Changed the carrier of Order #1001",
    "Marked Order #1001 Shipped",
  ]);
});

test("a Manager corrects the address until the Order ships", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const number = await placeOrder(dependencies, ada);
  const { customer } = (await getOrder(dependencies, ada, number))!;
  const correct = (address: string) => correctAddress(dependencies, manager, number, address);

  await correct(" 2 Oak Lane\r\nSalem ");
  await expect(correct("x".repeat(501))).rejects.toThrow(
    "Use at most 500 characters for the address.",
  );
  await shipOrder(dependencies, manager, number, nothingYet);
  await expect(correct("3 Elm Street")).rejects.toThrow(RefusedError);
  await expect(correct("3 Elm Street")).rejects.toThrow(
    "The shipping address can no longer change. Order #1001 is already Shipped.",
  );
  await deliverOrder(dependencies, manager, number);
  await expect(correct("")).rejects.toThrow(
    "can no longer change. Order #1001 is already Delivered.",
  );

  expect(await getOrder(dependencies, manager, number)).toMatchObject({
    address: "2 Oak Lane\nSalem",
  });
  // Where the Customer lives is another matter.
  expect(await getCustomer(dependencies, manager, customer.id)).toMatchObject({ address: null });
  // Without the address, which would stay there once the Customer is Anonymized.
  expect(await readLog(dependencies, ada)).toContain("Changed the shipping address of Order #1001");
});

test("an address that is corrected just as the Order ships is either in time or refused", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const numbers = await placeOrders(dependencies, ada, 10);

  for (const number of numbers) {
    const [shipping, correcting] = await Promise.allSettled([
      shipOrder(dependencies, ada, number, nothingYet),
      correctAddress(dependencies, ada, number, "2 Oak Lane"),
    ]);

    expect(shipping.status).toBe("fulfilled");
    const isInTime = correcting.status === "fulfilled";
    if (!isInTime) expect(correcting.reason).toBeInstanceOf(RefusedError);
    expect(await getOrder(dependencies, ada, number)).toMatchObject({
      address: isInTime ? "2 Oak Lane" : null,
    });
  }
});

test("a Manager keeps internal notes on an Order, also once it is Delivered, and Support reads them", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const support = await join(dependencies, ada, "support");
  const number = await placeOrder(dependencies, ada);
  const note = async (to: string) => {
    const { notes } = (await getOrder(dependencies, manager, number))!;
    await changeNotes(dependencies, manager, number, { from: notes ?? "", to });
  };
  expect(await getOrder(dependencies, support, number)).toMatchObject({ notes: null });

  await note("Call before delivery.\r\nRings twice.");
  await shipOrder(dependencies, manager, number, nothingYet);
  await deliverOrder(dependencies, manager, number);
  await note("Left with the neighbor.");
  await expect(note("x".repeat(5001))).rejects.toThrow(
    "Use at most 5000 characters for the notes.",
  );

  expect(await getOrder(dependencies, support, number)).toMatchObject({
    notes: "Left with the neighbor.",
  });
  expect((await readLog(dependencies, ada))[0]).toBe("Changed the internal notes of Order #1001");
  await note(" ");
  expect(await getOrder(dependencies, support, number)).toMatchObject({ notes: null });
});

test("notes never replace what a colleague has written in the meantime", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");
  const number = await placeOrder(dependencies, ada);
  const note = (actor: StaffMember, from: string, to: string) =>
    changeNotes(dependencies, actor, number, { from, to });

  await note(ada, "", "Leave with the neighbor.");
  await expect(note(manager, "", "Call first.")).rejects.toThrow(RefusedError);
  await expect(note(manager, "", "Call first.")).rejects.toThrow(
    "The notes have changed since you opened this page. Copy yours, reload it and add them again.",
  );
  expect(await getOrder(dependencies, ada, number)).toMatchObject({
    notes: "Leave with the neighbor.",
  });

  // Saving the same again is no conflict, as when the answer to an earlier attempt got lost.
  await note(ada, "", "Leave with the neighbor.");
  await note(manager, "Leave with the neighbor.", "Leave with the neighbor.\r\nCall first.");
  await note(ada, "Leave with the neighbor.\nCall first.", "Call first.");
  expect(await getOrder(dependencies, ada, number)).toMatchObject({ notes: "Call first." });
});

test("Support can neither correct the address nor change the notes", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const number = await placeOrder(dependencies, ada);
  const before = await getOrder(dependencies, ada, number);

  await expect(correctAddress(dependencies, support, number, "2 Oak Lane")).rejects.toThrow(
    NotAllowedError,
  );
  const notes = { from: "", to: "Fragile" };
  await expect(changeNotes(dependencies, support, number, notes)).rejects.toThrow(NotAllowedError);

  expect(await getOrder(dependencies, ada, number)).toEqual(before);
});

test("the Order Lines and amounts stay as they are, even if something else is asked for", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const number = await placeOrder(dependencies, ada);
  const { lines, tax, shippingFee, total } = (await getOrder(dependencies, ada, number))!;
  // As a request that did not come from the page could have.
  const more = { lines: [], tax: 0, shippingFee: "0", price: "1", quantity: "5" };

  await changeNotes(dependencies, ada, number, { from: "", to: "Fragile", ...more });
  await shipOrder(dependencies, ada, number, { ...nothingYet, ...more });
  await changeTracking(dependencies, ada, number, { carrier: "UPS", ...more });
  await markOrderPaid(dependencies, ada, number);
  await deliverOrder(dependencies, ada, number);

  expect(lines).toHaveLength(1);
  expect(await getOrder(dependencies, ada, number)).toMatchObject({
    lines,
    tax,
    shippingFee,
    total,
  });
});

test("Support marks several Orders shipped, and is told why some could not be", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const [first, second, third, fourth] = await placeOrders(dependencies, ada, 4);
  await shipOrder(dependencies, ada, second!, { carrier: "UPS", trackingNumber: "1Z999" });
  await shipOrder(dependencies, ada, third!, nothingYet);
  await deliverOrder(dependencies, ada, third!);

  const outcome = await shipOrders(dependencies, support, [
    fourth!,
    third!,
    second!,
    first!,
    first!,
    9999,
  ]);

  expect(outcome).toEqual({
    shipped: [1001, 1004],
    refused: [
      "Order #1002 is already Shipped.",
      "Order #1003 is already Delivered.",
      "Order #9999 does not exist.",
    ],
  });
  expect(
    (await listOrders(dependencies, ada, { fulfillment: "shipped" })).rows.map((row) => row.number),
  ).toEqual([1004, 1002, 1001]);
  expect(await getOrder(dependencies, ada, second!)).toMatchObject({ carrier: "UPS" });
  expect((await readLog(dependencies, ada)).slice(0, 3)).toEqual([
    "Marked Order #1004 Shipped",
    "Marked Order #1001 Shipped",
    "Marked Order #1003 Delivered",
  ]);

  expect(await shipOrders(dependencies, support, [first!])).toEqual({
    shipped: [],
    refused: ["Order #1001 is already Shipped."],
  });
  await expect(shipOrders(dependencies, support, [])).rejects.toThrow("Select at least one Order.");
});

test("when several people ship the same Orders at once, each is shipped once", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const numbers = await placeOrders(dependencies, ada, 5);

  const outcomes = await Promise.all([
    shipOrders(dependencies, ada, numbers),
    shipOrders(dependencies, ada, numbers.toReversed()),
    shipOrders(dependencies, ada, numbers.slice(2)),
  ]);

  expect(outcomes.flatMap(({ shipped }) => shipped).toSorted()).toEqual(numbers);
});

test("an Order tells everyone who may see it what happened to it and when", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const [number, other] = await placeOrders(dependencies, ada, 2);
  dependencies.clock.set(new Date("2026-03-11T10:00:00Z"));
  await markOrderPaid(dependencies, ada, number!);
  await markOrderPaid(dependencies, ada, other!);
  dependencies.clock.set(new Date("2026-03-12T11:00:00Z"));
  await shipOrder(dependencies, support, number!, nothingYet);

  expect(await listOrderActivity(dependencies, support, number!)).toEqual([
    {
      id: expect.any(Number),
      at: new Date("2026-03-10T09:00:00Z"),
      by: "Ada Park",
      description: "Created Order #1001 for Bo Reyes",
    },
    {
      id: expect.any(Number),
      at: new Date("2026-03-11T10:00:00Z"),
      by: "Ada Park",
      description: "Recorded the payment of Order #1001",
    },
    {
      id: expect.any(Number),
      at: new Date("2026-03-12T11:00:00Z"),
      by: "Cleo Hart",
      description: "Marked Order #1001 Shipped",
    },
  ]);
  // The rest of the Activity Log is still not for them.
  await expect(listActivity(dependencies, support)).rejects.toThrow(NotAllowedError);
  expect(await listOrderActivity(dependencies, support, 9999)).toEqual([]);
});
