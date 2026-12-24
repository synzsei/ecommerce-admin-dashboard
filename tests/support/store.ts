import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { createCategory, listCategoryChoices } from "@/operations/categories";
import type { Dependencies } from "@/operations/dependencies";
import { acceptInvitation, inviteStaffMember } from "@/operations/invitations";
import { createProduct, getProduct } from "@/operations/products";
import type { Role } from "@/operations/roles";
import { setUpStore } from "@/operations/set-up-store";
import type { StaffMember } from "@/operations/staff-member";
import { changeOptions } from "@/operations/variants";
import { orderLine, variant } from "@/server/db/schema";
import { owner } from "./people";
import type { createInbox } from "./stand-ins";

type DependenciesWithInbox = Dependencies & { email: ReturnType<typeof createInbox> };

/** Sets up the Store and returns its first Owner, Ada. */
export async function setUpFernway(dependencies: Dependencies) {
  const result = await setUpStore(dependencies, { storeName: "Fernway", owner });
  if (!result.created) throw new Error("Expected the Store to be created");
  return result.owner;
}

/** The token in the link of the newest email to this address, whatever the link is for. */
export function readToken({ email }: Pick<DependenciesWithInbox, "email">, to: string) {
  const newest = email.messages.findLast((message) => message.to === to);
  const token = /\/(?:invitation|reset-password)\/(\S+)/.exec(newest?.text ?? "")?.[1];
  if (!token) throw new Error(`Expected a link to have been sent to ${to}`);
  return token;
}

/** Cleo joins with this Role, by accepting an Invitation from the Staff Member. */
export async function join(dependencies: DependenciesWithInbox, inviter: StaffMember, role: Role) {
  const email = `${role}@fernway.test`;
  await inviteStaffMember(dependencies, inviter, { email, role });
  return acceptInvitation(dependencies, {
    token: readToken(dependencies, email),
    name: "Cleo Hart",
    password: "a long password",
  });
}

/** Creates a Category and returns its id. */
export async function addCategory(dependencies: Dependencies, actor: StaffMember, name: string) {
  await createCategory(dependencies, actor, name);
  const choices = await listCategoryChoices(dependencies, actor);
  return choices.find((category) => category.name === name)!.id;
}

/** Adds a Product that these tests need no more about, with a SKU of its own. Returns its id. */
export async function addProduct(
  dependencies: Dependencies,
  actor: StaffMember,
  values: { name: string; categoryId: string },
) {
  const rest = { description: "", sku: randomUUID(), price: "10", compareAtPrice: "" };
  return createProduct(dependencies, actor, { ...rest, ...values });
}

/**
 * Gives a Product these Options and no others, such as { Size: ["S", "M"] }. An Option or value that
 * it already has, by name, stays the same one.
 */
export async function setOptions(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  options: Record<string, string[]>,
) {
  const from = (await getProduct(dependencies, actor, productId))!.options;
  const to = Object.entries(options).map(([name, values]) => {
    const existing = from.find((option) => option.name === name);
    const findValue = (value: string) => existing?.values.find(({ name }) => name === value);
    return {
      id: existing?.id,
      name,
      values: values.map((value) => ({ id: findValue(value)?.id, name: value })),
    };
  });
  await changeOptions(dependencies, actor, productId, { from, to });
}

/** Goes past operations, because none of them creates an Order yet. */
export async function orderVariant({ db }: Pick<Dependencies, "db">, variantId: string) {
  await db.insert(orderLine).values({ id: randomUUID(), variantId });
}

/** Orders any one of its Variants. */
export async function orderProduct({ db }: Pick<Dependencies, "db">, productId: string) {
  const [ordered] = await db.select().from(variant).where(eq(variant.productId, productId));
  await orderVariant({ db }, ordered!.id);
}
