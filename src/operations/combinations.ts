/*
 * How Options make Variants. Nothing here needs the database, so that the page on which Options are
 * edited can use it too.
 */

export const MAX_OPTIONS = 3;
/** Of one Product. So many Variants still fit on its page. */
export const MAX_COMBINATIONS = 100;

export type OptionValue = { id: string; name: string };
export type Option = { id: string; name: string; values: OptionValue[] };

/** How many Variants there would be, with one for every combination of values. */
export const countCombinations = (options: { values: unknown[] }[]) =>
  options.reduce((count, { values }) => count * values.length, 1);

/** Every combination, in order, each as the id of one value for every Option. */
export const combine = (options: Pick<Option, "values">[]) =>
  options.reduce<string[][]>(
    (combinations, { values }) =>
      combinations.flatMap((combination) => values.map(({ id }) => [...combination, id])),
    [[]],
  );

/** Such as "M, Blue". Empty for a Product without Options. */
export const nameCombination = (options: Pick<Option, "values">[], valueIds: string[]) =>
  options
    .map(({ values }, index) => values.find(({ id }) => id === valueIds[index])?.name)
    .join(", ");

/** The same text for the same combination. */
export const combinationKey = (valueIds: string[]) => valueIds.join();

/** The combinations without a Variant, because someone removed it. */
export function findMissing(options: Pick<Option, "values">[], variants: AnyVariant[]) {
  const existing = new Set(variants.map(({ valueIds }) => combinationKey(valueIds)));
  return combine(options).filter((valueIds) => !existing.has(combinationKey(valueIds)));
}

type AnyVariant = { valueIds: string[] };

/** A combination that needs a new Variant. */
export type NewVariant<Variant> = {
  valueIds: string[];
  /** The Variant that is most like it, to start with the same price. */
  source: Variant;
  /** Whether it differs from that one only by an Option that is new. */
  isSplit: boolean;
};

/**
 * Works out what happens to the Variants of a Product when its Options change:
 * - A Variant stays the same one, whatever happens to the names and order of its values. It gets the
 *   first value of an Option that is new.
 * - It is dropped along with a value that it has. If an Option goes and leaves several the same, one
 *   of them stays: one that has been ordered, or else the first.
 * - Every combination with something new in it gets a new Variant. One that is missing because its
 *   Variant was removed stays missing.
 */
export function planVariants<Variant extends AnyVariant & { isOrdered: boolean }>(
  before: Option[],
  after: Option[],
  variants: Variant[],
) {
  const placeBefore = after.map(({ id }) => before.findIndex((option) => option.id === id));
  const stayingCount = placeBefore.filter((place) => place >= 0).length;
  const oldValues = new Set(before.flatMap(({ values }) => values.map(({ id }) => id)));
  const combinations = combine(after);
  const possible = new Set(combinations.map(combinationKey));

  const kept = new Map<string, { variant: Variant; valueIds: string[] }>();
  const dropped: Variant[] = [];
  for (const variant of variants.toSorted((a, b) => Number(b.isOrdered) - Number(a.isOrdered))) {
    const valueIds = after.map(({ values }, index) => {
      const place = placeBefore[index]!;
      return place >= 0 ? variant.valueIds[place]! : values[0]!.id;
    });
    const key = combinationKey(valueIds);
    if (!possible.has(key) || kept.has(key)) dropped.push(variant);
    else kept.set(key, { variant, valueIds });
  }

  const staying = variants.filter((variant) => !dropped.includes(variant));
  const added = combinations.flatMap((valueIds): NewVariant<Variant>[] => {
    if (kept.has(combinationKey(valueIds))) return [];
    const { source, shared } = findMostAlike(staying.length > 0 ? staying : variants, valueIds);
    const isSplit = shared === stayingCount;
    const isNew = valueIds.some((id, index) => placeBefore[index]! >= 0 && !oldValues.has(id));
    return isSplit || isNew ? [{ valueIds, source, isSplit }] : [];
  });

  return { kept: [...kept.values()], dropped, added };
}

/**
 * The Variant that shares the most values with a combination, and how many that is. Among equals,
 * the first.
 */
export function findMostAlike<Variant extends AnyVariant>(variants: Variant[], valueIds: string[]) {
  return variants
    .map((source) => ({
      source,
      shared: source.valueIds.filter((id) => valueIds.includes(id)).length,
    }))
    .reduce((best, other) => (other.shared > best.shared ? other : best));
}

/** What to tell whoever wants to remove a Variant that has been ordered. */
export const explainWhyVariantKept = ({ name }: { name: string }) =>
  `${name} has been ordered, so it cannot be removed. You can take it off sale instead.`;
