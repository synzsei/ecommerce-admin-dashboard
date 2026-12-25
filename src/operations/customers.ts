import { randomUUID } from "node:crypto";
import { eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { customerDetails, recordActivity } from "./activity";
import { readBrokenConstraint } from "./broken-constraint";
import type { Dependencies } from "./dependencies";
import { contains, findPage, inDirection, listViewShape, ROWS_PER_PAGE } from "./list-view";
import { requirePermission } from "./permissions";
import { phoneInput } from "./phone-input";
import { RefusedError } from "./refused-error";
import type { StaffMember } from "./staff-member";
import { emailInput } from "./staff-member-input";
import { linesOfText, optional, tidyText } from "./text-input";
import type { Transaction } from "@/server/db/database";
import { customer } from "@/server/db/schema";

/** As typed into a form. */
const customerInput = z.object({
  name: tidyText.pipe(
    z.string().min(1, "Enter a name.").max(120, "Use at most 120 characters for the name."),
  ),
  email: optional(
    emailInput.pipe(z.string().max(254, "Use at most 254 characters for the email address.")),
  ),
  phone: optional(
    phoneInput.pipe(z.string().max(40, "Use at most 40 characters for the phone number.")),
  ),
  address: optional(
    linesOfText.pipe(z.string().max(500, "Use at most 500 characters for the address.")),
  ),
});

export type CustomerInput = z.input<typeof customerInput>;

const customerChanges = customerInput.partial();

export const customerViewInput = z.object({
  ...listViewShape,
  sort: z.enum(["name", "email"]).default("name"),
});

/** Whether the phone number has the text in it. What is written between the digits does not matter. */
function hasPhone(text: string) {
  const isNumber = /\d/.test(text) && /^[\d\s()+./-]+$/.test(text);
  if (!isNumber) return contains(customer.phone, text);
  const digits = sql`regexp_replace(${customer.phone}, '[^0-9]', '', 'g')`;
  return contains(digits, text.replace(/\D/g, ""));
}

/** The Customers, each with how to reach them. */
export async function listCustomers(
  { db }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof customerViewInput> = {},
) {
  requirePermission(actor, "customers:view");
  const { search, sort, direction, page: asked } = customerViewInput.parse(input);
  const found = db
    .select({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
    })
    .from(customer)
    .where(
      search
        ? or(contains(customer.name, search), contains(customer.email, search), hasPhone(search))
        : undefined,
    )
    .as("found");

  const { offset, ...pages } = await findPage(db, found, asked);
  const byName = sql`lower(${found.name})`;
  const order =
    sort === "name"
      ? [inDirection(byName, direction)]
      : // Those without one come last either way.
        [sql`${found.email} is null`, inDirection(found.email, direction), byName];
  const rows = await db
    .select()
    .from(found)
    // Several may have the same name, but each needs its own place among the pages.
    .orderBy(...order, found.id)
    .limit(ROWS_PER_PAGE)
    .offset(offset);
  return { rows, ...pages };
}

/** Everything about a Customer, or nothing if there is no such Customer. */
export async function getCustomer({ db }: Dependencies, actor: StaffMember, id: string) {
  requirePermission(actor, "customers:view");
  const [found] = await db.select().from(customer).where(eq(customer.id, id));
  return found ?? null;
}

export type Customer = NonNullable<Awaited<ReturnType<typeof getCustomer>>>;

/** Refused because another Customer has the email address. Says who, so that a page can lead there. */
export class EmailTakenError extends RefusedError {
  constructor(readonly customer: Pick<Customer, "id" | "name">) {
    super(`${customer.name} already has this email address.`);
    this.name = "EmailTakenError";
  }
}

function requireReachable({ email, phone }: Pick<Customer, "email" | "phone">) {
  if (!email && !phone) throw new RefusedError("Enter an email address or a phone number.");
}

/** Makes a change to the Customers. The email address is the one that it gives someone, if any. */
async function changeCustomers(
  { db }: Dependencies,
  email: string | null | undefined,
  work: (tx: Transaction) => Promise<void>,
) {
  try {
    await db.transaction(work);
  } catch (error) {
    if (!email || readBrokenConstraint(error) !== "customer_email_unique") throw error;
    const [holder] = await db
      .select({ id: customer.id, name: customer.name })
      .from(customer)
      .where(eq(customer.email, email));
    // They may have been given another one just now.
    if (!holder) throw new RefusedError("Another Customer had this email address. Try again.");
    throw new EmailTakenError(holder);
  }
}

/** Adds a Customer. Returns their id. */
export async function createCustomer(
  dependencies: Dependencies,
  actor: StaffMember,
  input: CustomerInput,
) {
  requirePermission(actor, "customers:manage");
  const values = customerInput.parse(input);
  requireReachable(values);
  const id = randomUUID();
  await changeCustomers(dependencies, values.email, async (tx) => {
    await tx.insert(customer).values({ id, ...values });
    const what = { kind: "customer-created", customerId: id } as const;
    await recordActivity({ db: tx, clock: dependencies.clock }, actor, what);
  });
  return id;
}

/** Changes a Customer. What is left out stays as it is. */
export async function changeCustomer(
  dependencies: Dependencies,
  actor: StaffMember,
  id: string,
  input: Partial<CustomerInput>,
) {
  requirePermission(actor, "customers:manage");
  const changes = customerChanges.parse(input);
  await changeCustomers(dependencies, changes.email, async (tx) => {
    // Locked, so that a simultaneous change waits and then starts from what this one left.
    const [before] = await tx.select().from(customer).where(eq(customer.id, id)).for("update");
    if (!before) throw new RefusedError("This Customer no longer exists.");
    const after = { ...before, ...changes };
    requireReachable(after);
    const changed = customerDetails.filter((detail) => after[detail] !== before[detail]);
    if (changed.length === 0) return;

    await tx.update(customer).set(changes).where(eq(customer.id, id));
    for (const detail of changed) {
      const what = { kind: "customer-changed", customerId: id, detail } as const;
      await recordActivity({ db: tx, clock: dependencies.clock }, actor, what);
    }
  });
}
