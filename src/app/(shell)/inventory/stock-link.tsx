import Link from "next/link";
import { StockCount } from "@/components/stock-count";
import type { VariantStock } from "@/operations/inventory";

type StockLinkProps = {
  /** Missing for one that someone has only just added. */
  variant: VariantStock | undefined;
  /** What to call it, for screen readers. */
  name: string;
};

/** The stock of a Variant, which leads to its history. */
export function StockLink({ variant, name }: StockLinkProps) {
  if (!variant) return null;
  return (
    <Link href={`/inventory/${variant.id}`} className="inline-block py-1 underline">
      <StockCount stock={variant.stock} isLow={variant.isLow} />
      <span className="sr-only"> of {name}</span>
    </Link>
  );
}
