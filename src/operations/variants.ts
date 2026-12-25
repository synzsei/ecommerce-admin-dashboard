import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Activity } from "./activity";
import {
  changeProducts,
  describeVariantChanges,
  findImage,
  lockProduct,
  MAX_SKU_LENGTH,
  requireHigherCompareAtPrice,
  variantFields,
  type Product,
  type Variant,
} from "./change-products";
import {
  combinationKey,
  combine,
  countCombinations,
  explainWhyVariantKept,
  findMostAlike,
  MAX_COMBINATIONS,
  MAX_OPTIONS,
  nameCombination,
  planVariants,
  type NewVariant,
  type Option,
} from "./combinations";
import type { Dependencies } from "./dependencies";
import { readStore } from "./get-store";
import { readProductStock } from "./inventory";
import { RefusedError } from "./refused-error";
import type { StaffMember } from "./staff-member";
import { optional, tidyText } from "./text-input";
import type { Transaction } from "@/server/db/database";
import { optionValue, productOption, variant, variantValue } from "@/server/db/schema";

const variantInput = z.object({
  ...variantFields,
  /** One of the Product's images, or blank to show the main one. */
  imageId: optional(z.string()),
});
const variantChanges = variantInput.partial();
const priceChanges = variantChanges.pick({ price: true, compareAtPrice: true });

export type VariantInput = z.input<typeof variantInput>;
export type PricesInput = z.input<typeof priceChanges>;

const optionsInput = z
  .array(
    z.object({
      /** Left out for a new one, also for a value. */
      id: z.string().optional(),
      name: tidyText.pipe(
        z
          .string()
          .min(1, "Enter a name for every Option.")
          .max(40, "Use at most 40 characters for the name of an Option."),
      ),
      values: z.array(
        z.object({
          id: z.string().optional(),
          name: tidyText.pipe(
            z
              .string()
              .min(1, "Enter a name for every value, or remove it.")
              .max(40, "Use at most 40 characters for a value."),
          ),
        }),
      ),
    }),
  )
  .max(MAX_OPTIONS, `A Product can have at most ${MAX_OPTIONS} Options.`);

export type OptionsChange = {
  /** The Options as they were when the change was thought up. */
  from: Option[];
  /** All of them as they should be, in order. */
  to: z.input<typeof optionsInput>;
};

/** Makes a change to the Variants of a Product, and records everything that the work says it did. */
const changeVariants = (
  dependencies: Dependencies,
  actor: StaffMember,
  work: (tx: Transaction) => Promise<Activity[]>,
) =>
  changeProducts(dependencies, actor, work, {
    skuTaken: "Another Product or Variant already has this SKU.",
  });

/** Such as "M-SKY-BLUE". */
const writeSkuEnding = (values: string) =>
  values
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

/**
 * What the SKUs of a Product begin with, before the part that is about the values: "TEE", if its
 * first Variant is "TEE" or, in S and Red, "TEE-S-RED". If that does not tell, because the values
 * have other names by now, it is what all of its SKUs begin with.
 */
function findSkuBase(variants: Variant[]) {
  const { name, sku } = variants[0]!;
  const ending = `-${writeSkuEnding(name)}`;
  if (ending.length > 1 && sku.toUpperCase().endsWith(ending)) return sku.slice(0, -ending.length);
  const parts = sku.split("-");
  const others = variants.map((variant) => variant.sku.split("-"));
  const end = parts.findIndex((part, index) => others.some((other) => other[index] !== part));
  return end > 0 ? parts.slice(0, end).join("-") : sku;
}

/**
 * Makes up SKUs that nothing else has, such as "TEE-M-RED" for a T-shirt that has these Variants
 * already. Each is given the name of a new one.
 */
async function createSkuWriter(tx: Transaction, variants: Variant[]) {
  const base = findSkuBase(variants);
  // Leaves room for a number, which may replace the end of a long one.
  const start = base.slice(0, MAX_SKU_LENGTH - 10);
  const alike = await tx
    .select({ sku: variant.sku })
    .from(variant)
    .where(sql`starts_with(lower(${variant.sku}), lower(${start}))`);
  const taken = new Set(alike.map(({ sku }) => sku.toLowerCase()));

  return (name: string) => {
    const wanted = [base, writeSkuEnding(name)].filter(Boolean).join("-");
    for (let number = 1; ; number++) {
      const tail = number === 1 ? "" : `-${number}`;
      const made = wanted.slice(0, MAX_SKU_LENGTH - tail.length) + tail;
      if (taken.has(made.toLowerCase())) continue;
      taken.add(made.toLowerCase());
      return made;
    }
  };
}

/** Gives Variants their values of these Options, which they do not have yet. */
async function saveCombinations(
  tx: Transaction,
  options: Option[],
  variants: { id: string; valueIds: string[] }[],
) {
  const rows = variants.flatMap(({ id: variantId, valueIds }) =>
    options.map(({ id: optionId, values }) => {
      const valueId = values.find(({ id }) => valueIds.includes(id))!.id;
      return { variantId, optionId, valueId };
    }),
  );
  if (rows.length > 0) await tx.insert(variantValue).values(rows);
}

/**
 * Gives each combination a Variant, which starts with the prices of the one most like it. If only a
 * new Option tells them apart, it is also on sale or not like that one, and has the same image.
 */
async function insertVariants(
  tx: Transaction,
  productId: string,
  options: Option[],
  combinations: NewVariant<Variant>[],
  writeSku: (name: string) => string,
) {
  if (combinations.length === 0) return;
  const added = combinations.map((combination) => ({ id: randomUUID(), ...combination }));
  await tx.insert(variant).values(
    added.map(({ id, valueIds, source, isSplit }) => ({
      id,
      productId,
      sku: writeSku(nameCombination(options, valueIds)),
      price: source.price,
      compareAtPrice: source.compareAtPrice,
      isOnSale: isSplit ? source.isOnSale : true,
      imageId: isSplit ? source.imageId : null,
    })),
  );
  await saveCombinations(tx, options, added);
}

const keepsOne = "A Product always keeps at least one Variant.";

/** Returns what to put into the Activity Log. */
async function deleteVariants(
  tx: Transaction,
  product: Pick<Product, "id" | "name">,
  variants: Variant[],
) {
  const ordered = variants.find(({ isOrdered }) => isOrdered);
  if (ordered) throw new RefusedError(explainWhyVariantKept(ordered));
  const ids = variants.map(({ id }) => id);
  const stock = await readProductStock(tx, product.id);
  await tx.delete(variant).where(inArray(variant.id, ids));
  return variants.map((variant): Activity => ({
    kind: "variant-removed",
    name: nameInFull(product, variant),
    stock: stock.find(({ id }) => id === variant.id)?.stock,
  }));
}

/** The first name that is there twice, whatever the capitals. */
function findRepeated(named: { name: string }[]) {
  const names = named.map(({ name }) => name.toLowerCase());
  return named.find(({ name }, index) => names.indexOf(name.toLowerCase()) < index)?.name;
}

function requireSensible(options: { name: string; values: { name: string }[] }[]) {
  const repeated = findRepeated(options);
  if (repeated) throw new RefusedError(`There are two Options called "${repeated}".`);
  for (const { name, values } of options) {
    if (values.length === 0) throw new RefusedError(`${name} needs at least one value.`);
    const twice = findRepeated(values);
    if (twice) throw new RefusedError(`${name} has the value "${twice}" twice.`);
  }
  const count = countCombinations(options);
  if (count > MAX_COMBINATIONS) {
    throw new RefusedError(
      `These Options make ${count} combinations, but a Product can have at most ${MAX_COMBINATIONS}.`,
    );
  }
}

/** Whether every id that is given is one of these, and given once. */
function areAmong(existing: { id: string }[], given: { id?: string }[]) {
  const ids = given.flatMap(({ id }) => id ?? []);
  return new Set(ids).size === ids.length && ids.every((id) => existing.some((it) => it.id === id));
}

/** Refuses a change that was thought up for other Options than there are now. */
function requireCurrent(options: Option[], { from, to }: OptionsChange) {
  const isCurrent =
    isDeepStrictEqual(from, options) &&
    areAmong(options, to) &&
    to.every(({ id, values }) =>
      areAmong(options.find((option) => option.id === id)?.values ?? [], values),
    );
  if (!isCurrent) {
    throw new RefusedError(
      "The Options have changed since you opened this page. Reload it and try again.",
    );
  }
}

type Named = { id: string; name: string };

/** What became of some Options, or of some values of one. */
function compare<Item extends Named>(before: Item[], after: Item[]) {
  const findIn = (items: Item[], id: string) => items.find((item) => item.id === id);
  const staying = before.filter(({ id }) => findIn(after, id)).map(({ id }) => id);
  return {
    removed: before.filter(({ id }) => !findIn(after, id)),
    pairs: after.map((item) => ({ item, was: findIn(before, item.id) })),
    isReordered: !isDeepStrictEqual(
      staying,
      after.map(({ id }) => id).filter((id) => staying.includes(id)),
    ),
  };
}

/** For the Activity Log. */
function describeOptionChanges(name: string, before: Option[], after: Option[]) {
  const what: Activity[] = [];
  const options = compare(before, after);
  for (const { name: option } of options.removed)
    what.push({ kind: "option-removed", name, option });
  for (const { item, was } of options.pairs) {
    const option = item.name;
    if (!was) {
      what.push({
        kind: "option-added",
        name,
        option,
        values: item.values.map(({ name }) => name),
      });
      continue;
    }
    if (option !== was.name)
      what.push({ kind: "option-renamed", name, from: was.name, to: option });
    const values = compare(was.values, item.values);
    for (const { name: value } of values.removed) {
      what.push({ kind: "option-value-removed", name, option, value });
    }
    for (const { item: value, was } of values.pairs) {
      if (!was) what.push({ kind: "option-value-added", name, option, value: value.name });
      else if (was.name !== value.name) {
        what.push({ kind: "option-value-renamed", name, option, from: was.name, to: value.name });
      }
    }
    if (values.isReordered) what.push({ kind: "option-values-reordered", name, option });
  }
  if (options.isReordered) what.push({ kind: "options-reordered", name });
  return what;
}

/** Makes these the Options of a Product, except that no Variant has the new ones yet. */
async function saveOptions(tx: Transaction, productId: string, before: Option[], after: Option[]) {
  const idsOf = (items: Named[]) => items.map(({ id }) => id);
  const valuesOf = (options: Option[]) => options.flatMap(({ values }) => values);
  const { removed } = compare(before, after);
  const { removed: removedValues } = compare<Named>(valuesOf(before), valuesOf(after));
  await tx.delete(productOption).where(inArray(productOption.id, idsOf(removed)));
  await tx.delete(optionValue).where(inArray(optionValue.id, idsOf(removedValues)));
  if (after.length === 0) return;
  await tx
    .insert(productOption)
    .values(after.map(({ id, name }, position) => ({ id, productId, name, position })))
    .onConflictDoUpdate({
      target: productOption.id,
      set: { name: sql`excluded.name`, position: sql`excluded.position` },
    });
  await tx
    .insert(optionValue)
    .values(
      after.flatMap(({ id: optionId, values }) =>
        values.map(({ id, name }, position) => ({ id, optionId, name, position })),
      ),
    )
    .onConflictDoUpdate({
      target: optionValue.id,
      set: { name: sql`excluded.name`, position: sql`excluded.position` },
    });
}

/**
 * Changes the Options of a Product: adds, renames, reorders and removes them and their values. Its
 * Variants follow, as planVariants describes.
 */
export async function changeOptions(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  input: OptionsChange,
) {
  await changeVariants(dependencies, actor, async (tx) => {
    const to = optionsInput.parse(input.to);
    requireSensible(to);
    const product = await lockProduct(tx, productId);
    const { name, options: before, variants } = product;
    requireCurrent(before, input);

    const after = to.map(({ id = randomUUID(), name, values }) => ({
      id,
      name,
      values: values.map(({ id = randomUUID(), name }) => ({ id, name })),
    }));
    const { kept, dropped, added } = planVariants(before, after, variants);
    if (kept.length + added.length === 0) throw new RefusedError(keepsOne);
    const offSale = kept.find(({ variant }) => !variant.isOnSale)?.variant;
    if (after.length === 0 && offSale) {
      throw new RefusedError(`Put ${offSale.name} on sale before you remove the last Option.`);
    }
    const removals = await deleteVariants(tx, product, dropped);
    await saveOptions(tx, productId, before, after);
    await saveCombinations(
      tx,
      after.filter(({ id }) => !before.some((option) => option.id === id)),
      kept.map(({ variant, valueIds }) => ({ id: variant.id, valueIds })),
    );
    await insertVariants(tx, productId, after, added, await createSkuWriter(tx, variants));
    if (after.length === 0) {
      // The page says nothing of Variants any more, so nobody could see or change it.
      await tx.update(variant).set({ imageId: null }).where(eq(variant.productId, productId));
    }
    return [...describeOptionChanges(name, before, after), ...removals];
  });
}

/** Those of a Product's Variants, or none if one of them is gone. */
function findVariants({ options, variants }: Product, ids: string[]) {
  const found = variants.filter(({ id }) => ids.includes(id));
  // Without Options, the page says nothing of Variants, so whoever asks for one has an old page.
  if (options.length > 0 && found.length === new Set(ids).size) return found;
  throw new RefusedError(
    ids.length === 1
      ? "This Variant no longer exists."
      : "One of these Variants no longer exists, so nothing was changed.",
  );
}

/** Such as "T-shirt, M, Blue", for the Activity Log. */
const nameInFull = (product: Pick<Product, "name">, { name }: Pick<Variant, "name">) =>
  `${product.name}, ${name}`;

/** For the Activity Log. */
function describeImageChange(name: string, before: Variant, imageId: string | null): Activity[] {
  if (imageId === before.imageId) return [];
  return [{ kind: imageId ? "variant-image-changed" : "variant-image-removed", name }];
}

/** Changes the SKU, prices or image of a Variant. What is left out stays as it is. */
export async function changeVariant(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  id: string,
  input: Partial<VariantInput>,
) {
  await changeVariants(dependencies, actor, async (tx) => {
    const changes = variantChanges.parse(input);
    const product = await lockProduct(tx, productId);
    const [before] = findVariants(product, [id]);
    const after = { ...before!, ...changes };
    requireHigherCompareAtPrice(after);
    if (changes.imageId) findImage(product, changes.imageId);
    const { sku, price, compareAtPrice, imageId } = after;
    await tx.update(variant).set({ sku, price, compareAtPrice, imageId }).where(eq(variant.id, id));
    const { currency } = await readStore(tx);
    const name = nameInFull(product, after);
    return [
      ...describeVariantChanges({ kind: "variant-changed", name }, before!, after, currency),
      ...describeImageChange(name, before!, imageId),
    ];
  });
}

/** Gives several Variants of a Product the same prices: all of them, or none if one is refused. */
export async function setVariantPrices(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  ids: string[],
  input: PricesInput,
) {
  await changeVariants(dependencies, actor, async (tx) => {
    const changes = priceChanges.parse(input);
    if (ids.length === 0) throw new RefusedError("Select at least one Variant.");
    const product = await lockProduct(tx, productId);
    const found = findVariants(product, ids);
    const { currency } = await readStore(tx);
    const what: Activity[] = [];
    for (const before of found) {
      const after = { ...before, ...changes };
      requireHigherCompareAtPrice(after, before.name);
      const { price, compareAtPrice } = after;
      await tx.update(variant).set({ price, compareAtPrice }).where(eq(variant.id, before.id));
      what.push(
        ...describeVariantChanges(
          { kind: "variant-changed", name: nameInFull(product, before) },
          before,
          after,
          currency,
        ),
      );
    }
    return what;
  });
}

/** Puts a Variant on sale or takes it off, whatever the Product Status. */
export async function setVariantOnSale(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  id: string,
  isOnSale: boolean,
) {
  await changeVariants(dependencies, actor, async (tx) => {
    const product = await lockProduct(tx, productId);
    const [found] = findVariants(product, [id]);
    if (found!.isOnSale === isOnSale) return [];
    await tx.update(variant).set({ isOnSale }).where(eq(variant.id, id));
    return [
      {
        kind: isOnSale ? "variant-put-on-sale" : "variant-taken-off-sale",
        name: nameInFull(product, found!),
      },
    ];
  });
}

/** Removes a Variant, which only works if it was never ordered and is not the last. */
export async function removeVariant(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  id: string,
) {
  await changeVariants(dependencies, actor, async (tx) => {
    const product = await lockProduct(tx, productId);
    const found = findVariants(product, [id]);
    if (product.variants.length === 1) throw new RefusedError(keepsOne);
    return deleteVariants(tx, product, found);
  });
}

/** Adds the Variant for a combination whose own was removed. */
export async function addVariant(
  dependencies: Dependencies,
  actor: StaffMember,
  productId: string,
  valueIds: string[],
) {
  await changeVariants(dependencies, actor, async (tx) => {
    const product = await lockProduct(tx, productId);
    const { options, variants } = product;
    const isWanted = (ids: string[]) => combinationKey(ids) === combinationKey(valueIds);
    if (variants.some((existing) => isWanted(existing.valueIds))) {
      throw new RefusedError("There is already a Variant for this combination.");
    }
    if (!combine(options).some(isWanted)) {
      throw new RefusedError("This combination no longer exists.");
    }
    const { source } = findMostAlike(variants, valueIds);
    const writeSku = await createSkuWriter(tx, variants);
    await insertVariants(tx, productId, options, [{ valueIds, source, isSplit: false }], writeSku);
    const name = nameCombination(options, valueIds);
    return [{ kind: "variant-added", name: nameInFull(product, { name }) }];
  });
}
