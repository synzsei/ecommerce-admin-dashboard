import { writeAmount } from "@/operations/money";
import type { Variant } from "@/operations/products";

/** The SKU and prices of a Variant as someone would type them, for a form to start with. */
export const writeVariant = ({ sku, price, compareAtPrice }: Variant) => ({
  sku,
  price: writeAmount(price),
  compareAtPrice: compareAtPrice === null ? "" : writeAmount(compareAtPrice),
});
