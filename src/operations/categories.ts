import { randomUUID } from "node:crypto";
import { and, count, DrizzleQueryError, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { DatabaseError } from "pg";
import { z } from "zod";
import { recordActivity, type Activity } from "./activity";
import type { Dependencies } from "./dependencies";
import { contains, findPage, inDirection, listViewShape, ROWS_PER_PAGE } from "./list-view";
import { requirePermission } from "./permissions";
import { RefusedError } from "./refused-error";
import type { StaffMember } from "./staff-member";
import type { Transaction } from "@/server/db/database";
import { category, product } from "@/server/db/schema";

const nameInput = z
  .string()
  .normalize()
  // Two names that look the same on a page should be the same.
  .transform((name) => name.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Enter a name.").max(60, "Use at most 60 characters."));

export const categoryViewInput = z.object({
  ...listViewShape,
  sort: z.enum(["name", "products"]).default("name"),
  /** Whether to list only those with Products, or only those without. */
  holds: z.enum(["products", "nothing"]).optional(),
});

/** The Categories, each with how many Products it has. */
export async function listCategories(
  { db }: Dependencies,
  actor: StaffMember,
  view: z.input<typeof categoryViewInput> = {},
) {
  requirePermission(actor, "products:view");
  const { search, holds, sort, direction, page: asked } = categoryViewInput.parse(view);
  const counts = db
    .select({ categoryId: product.categoryId, products: count().as("products") })
    .from(product)
    .groupBy(product.categoryId)
    .as("counts");
  const found = db
    .select({
      id: category.id,
      name: category.name,
      products: sql<number>`coalesce(${counts.products}, 0)::int`.as("products"),
    })
    .from(category)
    .leftJoin(counts, eq(counts.categoryId, category.id))
    .where(
      and(
        search ? contains(category.name, search) : undefined,
        holds === "products" ? isNotNull(counts.categoryId) : undefined,
        holds === "nothing" ? isNull(counts.categoryId) : undefined,
      ),
    )
    .as("found");

  const { offset, ...pages } = await findPage(db, found, asked);
  const byName = sql`lower(${found.name})`;
  const rows = await db
    .select()
    .from(found)
    .orderBy(inDirection(sort === "name" ? byName : found.products, direction), byName)
    .limit(ROWS_PER_PAGE)
    .offset(offset);
  return { rows, ...pages };
}

export type ListedCategory = Awaited<ReturnType<typeof listCategories>>["rows"][number];

/** Postgres checks names itself, so this also holds for two people at the same moment. */
function describeProblem(error: unknown) {
  const cause = error instanceof DrizzleQueryError ? error.cause : undefined;
  return cause instanceof DatabaseError && cause.constraint === "category_name_unique"
    ? new RefusedError("There is already a Category with this name.")
    : error;
}

/** Makes a change to the Categories, and records what the work says it did, if anything. */
async function changeCategories(
  { db, clock }: Dependencies,
  actor: StaffMember,
  work: (tx: Transaction) => Promise<Activity | undefined>,
) {
  requirePermission(actor, "products:manage");
  try {
    await db.transaction(async (tx) => {
      const what = await work(tx);
      if (what) await recordActivity({ db: tx, clock }, actor, what);
    });
  } catch (error) {
    throw describeProblem(error);
  }
}

/** Reads a Category that is about to change. Until then, nobody else can change it. */
async function lockCategory(tx: Transaction, id: string) {
  const [found] = await tx.select().from(category).where(eq(category.id, id)).for("update");
  if (!found) throw new RefusedError("This Category no longer exists.");
  return found;
}

export async function createCategory(
  dependencies: Dependencies,
  actor: StaffMember,
  input: string,
) {
  await changeCategories(dependencies, actor, async (tx) => {
    const name = nameInput.parse(input);
    await tx.insert(category).values({ id: randomUUID(), name });
    return { kind: "category-created", name };
  });
}

export async function renameCategory(
  dependencies: Dependencies,
  actor: StaffMember,
  id: string,
  input: string,
) {
  await changeCategories(dependencies, actor, async (tx) => {
    const to = nameInput.parse(input);
    const { name: from } = await lockCategory(tx, id);
    if (from === to) return;
    await tx.update(category).set({ name: to }).where(eq(category.id, id));
    return { kind: "category-renamed", from, to };
  });
}

/** Deletes a Category without Products. */
export async function deleteCategory(dependencies: Dependencies, actor: StaffMember, id: string) {
  await changeCategories(dependencies, actor, async (tx) => {
    const { name } = await lockCategory(tx, id);
    // Only now, because the lock waits for anyone who is just adding one.
    const products = await tx.$count(product, eq(product.categoryId, id));
    if (products > 0) {
      const counted = products === 1 ? "1 Product" : `${products} Products`;
      throw new RefusedError(`${name} still has ${counted}. Move or delete them first.`);
    }
    await tx.delete(category).where(eq(category.id, id));
    return { kind: "category-deleted", name };
  });
}
