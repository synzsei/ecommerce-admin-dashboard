import { expect, type Page } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { customer as customerTable, order as orderTable, variant } from "@/server/db/schema";
import { arriveAs, test } from "../support/visitor";

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const card = (page: Page, title: string) =>
  page
    .getByRole("main")
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) });
const total = (page: Page) => card(page, "Total");

/** Says who the Order is for, once someone is chosen. */
const chosen = (page: Page) => card(page, "Customer").getByRole("paragraph").first();

async function expectChosen(page: Page, name: string) {
  await expect(chosen(page)).toHaveText(name);
  await expect(chosen(page)).toBeFocused();
}

const openOrders = (page: Page) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Orders" }).click();

test("a Manager takes a phone order, which is then in the list and with its Customer", async ({
  page,
  addStaff,
  addProducts,
  addCustomer,
  findVariants,
  stockUp,
}) => {
  test.slow();
  const word = await addProducts(2);
  const [first, second] = await findVariants(word);
  await stockUp(first!.id, 5);
  await stockUp(second!.id, 1);
  const customer = await addCustomer();
  await arriveAs(page, await addStaff({ role: "manager" }));
  await openOrders(page);
  await page.getByRole("link", { name: "Create an Order" }).click();
  await expect(heading(page)).toHaveText("A new Order");

  // In whatever order the call goes: first what, then who.
  await page.getByLabel("Search by name or SKU").fill(word);
  await page.getByRole("search", { name: "Search Variants" }).getByRole("button").click();
  await page.getByRole("button", { name: `Add ${word} 01` }).click();
  await page.getByRole("button", { name: `Add ${word} 02` }).click();
  await page.getByLabel(`Quantity of ${word} 01`).fill("3");
  await page.getByLabel("Shipping fee (USD)").fill("4.90");
  // $40.00 of goods with 8.25% of tax, and the shipping fee without any.
  await expect(total(page).getByRole("definition")).toHaveText([
    "$40.00",
    "$3.30",
    "$4.90",
    "$48.20",
  ]);

  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByText("Choose a Customer.")).toBeFocused();
  await page.getByLabel("Search by name, email or phone").fill(customer.email);
  await page.getByRole("search", { name: "Search Customers" }).getByRole("button").click();
  await page.getByRole("button", { name: `Choose ${customer.name}` }).click();
  await expectChosen(page, customer.name);
  await expect(page.getByLabel("Shipping address")).toHaveValue("1 Fern Way\nPortland, OR 97201");
  // Nothing of what was put together is lost on the way.
  await expect(page.getByLabel(`Quantity of ${word} 01`)).toHaveValue("3");
  await page.getByLabel(`Quantity of ${word} 02`).fill("2");
  await expect(page.getByText("Only 1 in stock")).toBeVisible();
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByText(`There is only 1 of ${word} 02 in stock.`)).toBeFocused();
  await page.getByRole("button", { name: `Remove ${word} 02` }).click();
  await expect(card(page, "Order Lines").getByRole("status")).toBeFocused();
  await page.getByLabel("Shipping address").fill("2 Oak Lane");
  await page.getByRole("button", { name: "Place Order" }).click();

  await expect(heading(page)).toHaveText(/^Order #\d{4}$/);
  const number = (await heading(page).textContent())!.replace("Order ", "");
  await expect(page).toHaveTitle(`Order ${number}`);
  await expect(total(page).getByRole("definition")).toHaveText([
    "$30.00",
    "$2.48",
    "$4.90",
    "$37.38",
  ]);
  await expect(page.getByRole("table", { name: "Order Lines" }).getByRole("cell")).toHaveText([
    `SKU${word}-01`,
    "Price$10.00",
    "Quantity3",
    "Amount$30.00",
  ]);
  await expect(page.getByText("2 Oak Lane")).toBeVisible();

  await openOrders(page);
  await page.getByLabel("Search by number or Customer").fill(number);
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("cell")).toContainText([
    `Customer${customer.name}`,
    "Placed",
    "Payment StatusUnpaid",
    "Fulfillment StatusUnfulfilled",
    "Total$37.38",
  ]);

  await page.goto(`/customers/${customer.id}`);
  await page.getByRole("table", { name: "Orders" }).getByRole("link", { name: number }).click();
  await expect(heading(page)).toHaveText(`Order ${number}`);
  await page.goto(`/inventory/${first!.id}`);
  await expect(page.getByRole("link", { name: `Order ${number}` })).toBeVisible();
});

test("a new Customer is created without losing the Order, or found to be there already", async ({
  page,
  addStaff,
  addProducts,
  addCustomer,
  findVariants,
  stockUp,
}) => {
  const word = await addProducts(1);
  await stockUp((await findVariants(word))[0]!.id, 5);
  const existing = await addCustomer();
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/orders/new?variants=${word}`);
  await page.getByRole("button", { name: `Add ${word} 01` }).click();
  const dialog = page.getByRole("dialog", { name: "New Customer" });

  await page.getByRole("button", { name: "Create a new Customer" }).click();
  await dialog.getByLabel("Name").fill("Someone else");
  await dialog.getByLabel("Email").fill(existing.email);
  await dialog.getByRole("button", { name: "Create Customer" }).click();
  await expect(dialog.getByText(`${existing.name} already has this email address.`)).toBeFocused();
  await dialog.getByRole("button", { name: `Choose ${existing.name}` }).click();
  await expectChosen(page, existing.name);

  await page.getByRole("button", { name: "Choose another" }).click();
  await page.getByRole("button", { name: "Create a new Customer" }).click();
  await dialog.getByLabel("Name").fill(`${word} Lund`);
  await dialog.getByLabel("Phone").fill("555 0100");
  await dialog.getByLabel("Address").fill("3 Elm Street");
  await dialog.getByRole("button", { name: "Create Customer" }).click();

  await expectChosen(page, `${word} Lund`);
  await expect(page.getByLabel("Shipping address")).toHaveValue("3 Elm Street");
  await expect(page.getByLabel(`Quantity of ${word} 01`)).toHaveValue("1");
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(heading(page)).toHaveText(/^Order #/);
  await expect(page.getByRole("link", { name: `${word} Lund` })).toBeVisible();
});

test("nothing of the Order is lost while the page is slow to follow", async ({
  page,
  addStaff,
  addProducts,
  addCustomer,
  findVariants,
  stockUp,
}) => {
  const word = await addProducts(2);
  const [first, second] = await findVariants(word);
  await stockUp(first!.id, 5);
  await stockUp(second!.id, 1);
  const customer = await addCustomer();
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/orders/new?customers=${customer.email}`);
  await page.getByLabel("Shipping address").fill("2 Oak Lane");
  await page.route(/orders\/new/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });

  // Searches before whoever was chosen has loaded.
  await page.getByRole("button", { name: `Choose ${customer.name}` }).click();
  await page.getByLabel("Search by name or SKU").fill(word);
  await card(page, "Variants on sale").getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: `Add ${word} 01` }).click();
  await page.getByRole("button", { name: `Add ${word} 02` }).click();
  await expect(chosen(page)).toHaveText(customer.name);
  await expect(page.getByLabel("Shipping address")).toHaveValue("2 Oak Lane");

  // Corrects a quantity before the Order is refused for another one.
  await page.getByLabel(`Quantity of ${word} 02`).fill("3");
  await page.getByRole("button", { name: "Place Order" }).click();
  await page.getByLabel(`Quantity of ${word} 02`).fill("1");
  await expect(page.getByText(`There is only 1 of ${word} 02 in stock.`)).toBeVisible();
  await expect(page.getByLabel(`Quantity of ${word} 02`)).toHaveValue("1");
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(heading(page)).toHaveText(/^Order #/);
  await expect(card(page, "Customer")).toContainText("2 Oak Lane");
});

test("an Order whose answer got lost is not placed twice", async ({
  page,
  addStaff,
  addProducts,
  addCustomer,
  findVariants,
  stockUp,
}) => {
  const word = await addProducts(1);
  await stockUp((await findVariants(word))[0]!.id, 5);
  const customer = await addCustomer();
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/orders/new?customer=${customer.id}&variants=${word}`);
  await page.getByRole("button", { name: `Add ${word} 01` }).click();
  // The first attempt arrives, but what came of it does not.
  let isLost = false;
  await page.route(/orders\/new/, async (route) => {
    if (isLost || route.request().method() !== "POST") return route.continue();
    isLost = true;
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByText("That did not work. Try again.")).toBeVisible();

  await page.getByLabel(`Quantity of ${word} 01`).fill("2");
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByText("This was already placed as Order #")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Order #" })).toBeVisible();

  await page.getByLabel(`Quantity of ${word} 01`).fill("1");
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(heading(page)).toHaveText(/^Order #/);
  await page.goto(`/customers/${customer.id}`);
  await expect(page.getByRole("status").filter({ hasText: "1 Order, sorted" })).toBeVisible();
});

test("an Order whose price has changed since is not placed before that is seen", async ({
  page,
  db,
  addStaff,
  addProducts,
  addCustomer,
  findVariants,
  stockUp,
}) => {
  const word = await addProducts(1);
  const { id } = (await findVariants(word))[0]!;
  await stockUp(id, 5);
  const customer = await addCustomer();
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/orders/new?customer=${customer.id}&variants=${word}`);
  await page.getByRole("button", { name: `Add ${word} 01` }).click();
  await page.getByLabel("Shipping fee (USD)").fill("0");
  await expect(total(page)).toContainText("$10.83");

  await db.update(variant).set({ price: 20_00 }).where(eq(variant.id, id));
  await page.getByRole("button", { name: "Place Order" }).click();

  await expect(page.getByText("The total is now $21.65 instead of $10.83")).toBeFocused();
  await expect(total(page).getByRole("definition").last()).toHaveText("$21.65");
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(heading(page)).toHaveText(/^Order #/);
  await expect(total(page)).toContainText("$21.65");
});

test("Support looks an Order up without a way to create one", async ({
  page,
  addStaff,
  addProducts,
  findVariants,
  order,
}) => {
  const word = await addProducts(1);
  const number = await order((await findVariants(word))[0]!.id);
  await arriveAs(page, await addStaff({ role: "support" }));
  await openOrders(page);
  await expect(page.getByRole("link", { name: "Create an Order" })).toHaveCount(0);

  await page.getByLabel("Search by number or Customer").fill(`#${number}`);
  await page.getByLabel("Payment Status").selectOption("Unpaid");
  await page.getByLabel("Placed from").fill("2026-01-01");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(`/orders?search=%23${number}&payment=unpaid&from=2026-01-01`);
  await page.getByRole("link", { name: `#${number}` }).click();
  await expect(heading(page)).toHaveText(`Order #${number}`);

  await page.goto("/orders/new");
  await expect(heading(page)).toHaveText("Not part of your Role");
  await page.goto("/orders/99999999999");
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
});

test("a Manager takes an Order to the Customer's door, and sees what happened", async ({
  page,
  addStaff,
  addProducts,
  findVariants,
  order,
}) => {
  const word = await addProducts(1);
  const number = await order((await findVariants(word))[0]!.id);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/orders/${number}`);
  const payment = card(page, "Payment");
  const shipping = card(page, "Shipping");
  const notes = card(page, "Internal notes");

  await page.getByRole("button", { name: "Correct the address" }).click();
  await page.getByLabel("Shipping address").fill("2 Oak Lane\nSalem");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Saved the shipping address.")).toBeFocused();
  await expect(card(page, "Customer")).toContainText("2 Oak Lane\nSalem");
  await notes.getByLabel("Notes for colleagues").fill("Ring twice.");
  await notes.getByRole("button", { name: "Save notes" }).click();
  await expect(page.getByText("Saved the notes.")).toBeFocused();

  // Before it is paid.
  await shipping.getByRole("button", { name: "Mark Shipped" }).click();
  await expect(page.getByText("The Order is now Shipped.")).toBeFocused();
  await expect(page.getByRole("button", { name: "Correct the address" })).toHaveCount(0);
  await shipping.getByLabel("Carrier").fill("UPS");
  await shipping.getByLabel("Tracking number").fill("1Z999");
  await shipping.getByRole("button", { name: "Save carrier and tracking number" }).click();
  await expect(page.getByText("Saved the carrier and tracking number.")).toBeFocused();
  await shipping.getByRole("button", { name: "Mark Delivered" }).click();
  await expect(page.getByText("The Order is now Delivered.")).toBeFocused();
  await expect(shipping.getByRole("button", { name: /^Mark/ })).toHaveCount(0);

  await expect(payment).toContainText("This does not collect any");
  await payment.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByText("The payment was recorded.")).toBeFocused();
  await expect(payment.getByRole("button")).toHaveCount(0);

  await page.reload();
  await expect(payment.getByRole("definition").first()).toHaveText("Paid");
  await expect(shipping.getByRole("definition")).toHaveText("Delivered");
  await expect(shipping.getByLabel("Carrier")).toHaveValue("UPS");
  await expect(shipping.getByLabel("Tracking number")).toHaveValue("1Z999");
  await expect(notes.getByLabel("Notes for colleagues")).toHaveValue("Ring twice.");
  await expect(card(page, "Order Lines").getByRole("textbox")).toHaveCount(0);
  await expect(card(page, "What happened").getByRole("listitem")).toContainText([
    `Created Order #${number} for Bo Reyes`,
    `Changed the shipping address of Order #${number}`,
    `Changed the internal notes of Order #${number}`,
    `Marked Order #${number} Shipped`,
    "Changed the carrier",
    "Changed the tracking number",
    `Marked Order #${number} Delivered`,
    `Recorded the payment of Order #${number}by Cleo Hart`,
  ]);
});

test("a correction of the address that comes too late is explained, and not lost", async ({
  page,
  addStaff,
  addProducts,
  findVariants,
  order,
  openOnAnotherDevice,
}) => {
  const word = await addProducts(1);
  const number = await order((await findVariants(word))[0]!.id);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/orders/${number}`);
  await page.getByRole("button", { name: "Correct the address" }).click();
  await page.getByLabel("Shipping address").fill("2 Oak Lane");

  const colleague = await openOnAnotherDevice();
  await arriveAs(colleague, await addStaff({ role: "support" }));
  await colleague.goto(`/orders/${number}`);
  await colleague.getByRole("button", { name: "Mark Shipped" }).click();
  await expect(colleague.getByText("The Order is now Shipped.")).toBeVisible();
  await page.getByRole("button", { name: "Save address" }).click();

  await expect(
    page.getByText(
      `The shipping address can no longer change. Order #${number} is already Shipped.`,
    ),
  ).toBeFocused();
  await expect(page.getByLabel("Shipping address")).toHaveValue("2 Oak Lane");
});

test("what was typed stays when a colleague was faster", async ({
  page,
  addStaff,
  addProducts,
  findVariants,
  order,
  openOnAnotherDevice,
}) => {
  const word = await addProducts(1);
  const number = await order((await findVariants(word))[0]!.id);
  await arriveAs(page, await addStaff({ role: "manager" }));
  await page.goto(`/orders/${number}`);
  const colleague = await openOnAnotherDevice();
  await arriveAs(colleague, await addStaff({ role: "manager" }));
  await colleague.goto(`/orders/${number}`);
  await colleague.getByLabel("Notes for colleagues").fill("Leave with the neighbor.");
  await colleague.getByRole("button", { name: "Save notes" }).click();
  await expect(colleague.getByText("Saved the notes.")).toBeVisible();
  await colleague.getByRole("button", { name: "Mark Shipped" }).click();
  await expect(colleague.getByText("The Order is now Shipped.")).toBeVisible();

  await page.getByLabel("Notes for colleagues").fill("Call first.");
  await page.getByRole("button", { name: "Save notes" }).click();
  await expect(page.getByText("The notes have changed since you opened this page.")).toBeFocused();
  await expect(page.getByLabel("Notes for colleagues")).toHaveValue("Call first.");
  await page.getByLabel("Tracking number").fill("1Z999");
  await page.getByRole("button", { name: "Mark Shipped" }).click();
  await expect(page.getByText(`Order #${number} is already Shipped.`)).toBeFocused();
  await expect(page.getByLabel("Tracking number")).toHaveValue("1Z999");
});

test("Support ships several Orders at once from the list, but records no payment", async ({
  page,
  db,
  addStaff,
  addProducts,
  findVariants,
  order,
}) => {
  const word = await addProducts(1);
  const { id } = (await findVariants(word))[0]!;
  const numbers = [await order(id), await order(id), await order(id)];
  const customer = `${word} Lund`;
  // So that a search finds these alone.
  const orders = db.select({ id: orderTable.customerId }).from(orderTable);
  await db
    .update(customerTable)
    .set({ name: customer })
    .where(inArray(customerTable.id, orders.where(inArray(orderTable.number, numbers))));
  await arriveAs(page, await addStaff({ role: "support" }));
  await page.goto(`/orders/${numbers[0]}`);
  await expect(page.getByRole("button", { name: "Record payment" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Correct the address" })).toHaveCount(0);
  await expect(page.getByLabel("Notes for colleagues")).toHaveCount(0);
  await page.getByLabel("Carrier").fill("UPS");
  await page.getByRole("button", { name: "Mark Shipped" }).click();
  await expect(page.getByText("The Order is now Shipped.")).toBeFocused();

  await page.goto(`/orders?search=${encodeURIComponent(customer)}`);
  const ship = page.getByRole("button", { name: "Mark selected Shipped" });
  await ship.click();
  await expect(page.getByText("Select at least one Order.")).toBeFocused();
  await page.getByRole("button", { name: "Select all on this page" }).click();
  await ship.click();
  await expect(
    page.getByText(`2 Orders are now Shipped. Order #${numbers[0]} is already Shipped.`),
  ).toBeFocused();
  await expect(page.getByRole("cell", { name: "Shipped" })).toHaveCount(3);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await page.getByRole("checkbox", { name: `Select Order #${numbers[1]}` }).check();
  await ship.click();
  await expect(page.getByText(`Order #${numbers[1]} is already Shipped.`)).toBeFocused();
});
