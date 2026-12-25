import { expect } from "vitest";
import { listActivity } from "@/operations/activity";
import {
  changeCustomer,
  createCustomer,
  EmailTakenError,
  getCustomer,
  listCustomers,
  type CustomerInput,
} from "@/operations/customers";
import { requestPasswordReset } from "@/operations/password-reset";
import { NotAllowedError } from "@/operations/permissions";
import { RefusedError } from "@/operations/refused-error";
import { listStaff } from "@/operations/staff";
import { test } from "../support/operations";
import { owner } from "../support/people";
import { canSignIn, signIn } from "../support/sign-in";
import { join, setUpFernway } from "../support/store";

const bo = {
  name: "Bo Reyes",
  email: "bo@example.com",
  phone: "+1 (555) 010-0199",
  address: "1 Fern Way\nPortland, OR 97201",
};

/** What the form sends when only these fields were filled in. */
const filledIn = (values: Partial<CustomerInput>): CustomerInput => ({
  name: "Bo Reyes",
  email: "",
  phone: "",
  address: "",
  ...values,
});

test("a Manager adds a Customer, who is listed, has a page and is recorded", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const manager = await join(dependencies, ada, "manager");

  const id = await createCustomer(dependencies, manager, {
    name: "  Bo   Reyes ",
    email: " Bo@Example.com ",
    phone: " +1 (555) 010-0199 ",
    address: " 1 Fern Way\r\nPortland, OR 97201 ",
  });

  expect(await getCustomer(dependencies, manager, id)).toEqual({ id, ...bo });
  const { rows } = await listCustomers(dependencies, manager);
  expect(rows).toEqual([{ id, name: bo.name, email: bo.email, phone: bo.phone }]);
  expect((await listActivity(dependencies, ada)).entries[0]).toMatchObject({
    by: "Cleo Hart",
    description: "Created the Customer Bo Reyes",
  });
  expect(await getCustomer(dependencies, manager, "made-up")).toBeNull();
});

test("a Customer needs a name, and an email address or a phone number", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const add = (values: Partial<CustomerInput>) =>
    createCustomer(dependencies, ada, filledIn(values));

  const unreachable = "Enter an email address or a phone number.";
  await expect(add({ address: "1 Fern Way" })).rejects.toThrow(unreachable);
  await expect(add({ email: "  ", phone: " " })).rejects.toThrow(unreachable);
  await expect(add({ name: "  ", phone: "555 0100" })).rejects.toThrow("Enter a name.");
  expect((await listCustomers(dependencies, ada)).total).toBe(0);

  const byPhone = await add({ phone: "555 0100" });
  const byEmail = await add({ email: "bo@example.com" });
  expect(await getCustomer(dependencies, ada, byPhone)).toMatchObject({
    email: null,
    phone: "555 0100",
    address: null,
  });
  expect(await getCustomer(dependencies, ada, byEmail)).toMatchObject({
    email: "bo@example.com",
    phone: null,
  });
});

test.for([
  {
    problem: "half an email address",
    input: { email: "bo@" },
    reason: "Enter a valid email address.",
  },
  {
    problem: "an endless email address",
    input: { email: `${"x".repeat(250)}@example.com` },
    reason: "Use at most 254 characters for the email address.",
  },
  {
    problem: "a phone number of words",
    input: { phone: "call me" },
    reason: "Enter a phone number with at least 3 digits.",
  },
  {
    problem: "an endless phone number",
    input: { phone: "5".repeat(41) },
    reason: "Use at most 40 characters for the phone number.",
  },
  {
    problem: "an endless name",
    input: { name: "x".repeat(121) },
    reason: "Use at most 120 characters for the name.",
  },
  {
    problem: "an endless address",
    input: { address: "x".repeat(501) },
    reason: "Use at most 500 characters for the address.",
  },
])("a Customer is refused with $problem", async ({ input, reason }, { dependencies }) => {
  const ada = await setUpFernway(dependencies);

  const adding = createCustomer(dependencies, ada, filledIn({ email: "bo@example.com", ...input }));

  await expect(adding).rejects.toThrow(reason);
});

test("an email address belongs to one Customer, however it is capitalized", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await createCustomer(dependencies, ada, bo);
  const log = await listActivity(dependencies, ada);

  const adding = createCustomer(
    dependencies,
    ada,
    filledIn({ name: "B. Reyes", email: "BO@example.COM" }),
  );

  const refusal = await adding.catch((error: unknown) => error);
  expect(refusal).toBeInstanceOf(EmailTakenError);
  expect(refusal).toMatchObject({
    message: "Bo Reyes already has this email address.",
    customer: { id, name: "Bo Reyes" },
  });
  expect((await listCustomers(dependencies, ada)).total).toBe(1);
  expect(await listActivity(dependencies, ada)).toEqual(log);
  // Several people may share a phone number, such as that of an office.
  await createCustomer(dependencies, ada, filledIn({ name: "Cy Lund", phone: bo.phone }));
});

test("two people who add the same Customer at the same moment make one", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  const outcomes = await Promise.allSettled(
    ["bo@example.com", "Bo@example.com", "BO@EXAMPLE.COM"].map((email) =>
      createCustomer(dependencies, ada, filledIn({ email })),
    ),
  );

  const { rows } = await listCustomers(dependencies, ada);
  expect(rows).toHaveLength(1);
  const added = outcomes.flatMap((outcome) =>
    outcome.status === "fulfilled" ? [outcome.value] : [],
  );
  expect(added).toEqual([rows[0]!.id]);
  const refusals = outcomes.flatMap((outcome) =>
    outcome.status === "rejected" ? [outcome.reason] : [],
  );
  const pointer = expect.objectContaining({ customer: { id: rows[0]!.id, name: "Bo Reyes" } });
  expect(refusals).toEqual([pointer, pointer]);
});

test("changing a Customer records which details, but not what they were", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await createCustomer(dependencies, ada, bo);
  const descriptions = async () =>
    (await listActivity(dependencies, ada)).entries.map(({ description }) => description);

  await changeCustomer(dependencies, ada, id, { phone: "555 0123", address: "" });
  // Left as they are, also when written differently.
  await changeCustomer(dependencies, ada, id, { name: " Bo  Reyes ", email: "BO@example.com" });

  expect(await getCustomer(dependencies, ada, id)).toEqual({
    ...bo,
    id,
    phone: "555 0123",
    address: null,
  });
  expect(await descriptions()).toEqual([
    "Changed the address of the Customer Bo Reyes",
    "Changed the phone number of the Customer Bo Reyes",
    "Created the Customer Bo Reyes",
  ]);

  await changeCustomer(dependencies, ada, id, { name: "Bo Lund", email: "bo.lund@example.com" });

  // Entries follow the name, so that it can disappear from all of them.
  expect(await descriptions()).toEqual([
    "Changed the email address of the Customer Bo Lund",
    "Changed the name of the Customer Bo Lund",
    "Changed the address of the Customer Bo Lund",
    "Changed the phone number of the Customer Bo Lund",
    "Created the Customer Bo Lund",
  ]);
  await expect(changeCustomer(dependencies, ada, "made-up", { name: "Cy" })).rejects.toThrow(
    "This Customer no longer exists.",
  );
});

test("a change cannot leave a Customer unreachable or with another's email address", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await createCustomer(dependencies, ada, bo);
  const cy = await createCustomer(
    dependencies,
    ada,
    filledIn({ name: "Cy Lund", email: "cy@example.com" }),
  );
  const log = await listActivity(dependencies, ada);

  await expect(changeCustomer(dependencies, ada, cy, { email: "" })).rejects.toThrow(
    "Enter an email address or a phone number.",
  );
  await expect(
    changeCustomer(dependencies, ada, cy, { name: "Cy L.", email: "BO@example.com" }),
  ).rejects.toMatchObject({ customer: { id, name: "Bo Reyes" } });

  expect(await getCustomer(dependencies, ada, cy)).toMatchObject({
    name: "Cy Lund",
    email: "cy@example.com",
  });
  expect(await listActivity(dependencies, ada)).toEqual(log);
});

test("two people who each remove one way to reach a Customer leave the other", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const id = await createCustomer(dependencies, ada, bo);

  const outcomes = await Promise.allSettled([
    changeCustomer(dependencies, ada, id, { email: "" }),
    changeCustomer(dependencies, ada, id, { phone: "" }),
  ]);

  expect(outcomes.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
  const refused = outcomes.find((outcome) => outcome.status === "rejected");
  expect(refused?.reason).toBeInstanceOf(RefusedError);
});

test("Support looks Customers up but cannot change them", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const id = await createCustomer(dependencies, ada, bo);

  await expect(createCustomer(dependencies, support, filledIn({ phone: "555" }))).rejects.toThrow(
    NotAllowedError,
  );
  await expect(changeCustomer(dependencies, support, id, { name: "Bo" })).rejects.toThrow(
    NotAllowedError,
  );

  expect(await getCustomer(dependencies, support, id)).toEqual({ id, ...bo });
  expect((await listCustomers(dependencies, support)).total).toBe(1);
});

test("a Customer cannot sign in, and has no link to a Staff Member with the same email", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await createCustomer(dependencies, ada, bo);

  await requestPasswordReset(dependencies, bo.email);
  expect(dependencies.email.messages).toEqual([]);
  expect(await canSignIn(dependencies, { email: bo.email, password: owner.password })).toBe(false);

  const id = await createCustomer(dependencies, ada, filledIn({ name: "Ada", email: owner.email }));
  await changeCustomer(dependencies, ada, id, { name: "Ada P.", email: "ada@example.com" });

  const signedIn = await signIn(dependencies, owner);
  expect(await signedIn.findActor()).toMatchObject({ name: owner.name, email: owner.email });
  expect((await listStaff(dependencies, ada)).map(({ email }) => email)).toEqual([owner.email]);
});

test("Customers can be searched by name, email address or phone number", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await createCustomer(dependencies, ada, bo);
  await createCustomer(
    dependencies,
    ada,
    filledIn({ name: "Zoë Lund", email: "hello@lund.example" }),
  );
  await createCustomer(dependencies, ada, filledIn({ name: "Cy Moss", phone: "030/123456 ext 7" }));
  const found = async (search: string) =>
    (await listCustomers(dependencies, ada, { search })).rows.map(({ name }) => name);

  expect(await found("REYES")).toEqual(["Bo Reyes"]);
  expect(await found("zoë  l")).toEqual(["Zoë Lund"]);
  expect(await found("Hello@")).toEqual(["Zoë Lund"]);
  expect(await found("example")).toEqual(["Bo Reyes", "Zoë Lund"]);
  // However either was written.
  expect(await found("(555) 010")).toEqual(["Bo Reyes"]);
  expect(await found("5550100199")).toEqual(["Bo Reyes"]);
  expect(await found("555.010.0199")).toEqual(["Bo Reyes"]);
  expect(await found("030 12 34 56")).toEqual(["Cy Moss"]);
  expect(await found("ext 7")).toEqual(["Cy Moss"]);
  expect(await found("030-123456 EXT. 7")).toEqual(["Cy Moss"]);
  // With the hyphens of a web page.
  expect(await found("010\u20110199")).toEqual(["Bo Reyes"]);
  // Digits next to words are not a phone number, and signs alone are not one either.
  expect(await found("Moss 030")).toEqual([]);
  expect(await found("--")).toEqual([]);
  expect(await found("%")).toEqual([]);
  // Where they live is not searched.
  expect(await found("Portland")).toEqual([]);
});

test("Customers are sorted by name or email address, 25 at a time", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const add = (name: string, email: string) =>
    createCustomer(dependencies, ada, filledIn({ name, email, phone: "555 0100" }));
  await add("cy", "a@example.com");
  await add("Bo", "");
  await add("Di", "b@example.com");
  const found = async (view?: Parameters<typeof listCustomers>[2]) =>
    (await listCustomers(dependencies, ada, view)).rows.map(({ name }) => name);

  expect(await found()).toEqual(["Bo", "cy", "Di"]);
  expect(await found({ direction: "desc" })).toEqual(["Di", "cy", "Bo"]);
  // Those without one come last either way.
  expect(await found({ sort: "email" })).toEqual(["cy", "Di", "Bo"]);
  expect(await found({ sort: "email", direction: "desc" })).toEqual(["Di", "cy", "Bo"]);

  // All with the same name, and still each on one page only.
  for (let number = 1; number <= 27; number++) await add("Ed", "");
  const pages = await Promise.all(
    [1, 2].map((page) => listCustomers(dependencies, ada, { search: "ed", page })),
  );
  expect(pages).toMatchObject([
    { total: 27, page: 1, pageCount: 2 },
    { total: 27, page: 2, pageCount: 2 },
  ]);
  expect(pages.map(({ rows }) => rows.length)).toEqual([25, 2]);
  expect(new Set(pages.flatMap(({ rows }) => rows.map(({ id }) => id))).size).toBe(27);
});
